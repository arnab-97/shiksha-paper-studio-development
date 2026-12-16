import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { PrintableAssessment } from './printable-assessment'

type Props = { params: Promise<{ id: string }> }

export default async function PrintableAssessmentPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: assessment } = await supabase.from('assessments').select('id,title,paper_id,owner_id').eq('id', id).eq('owner_id', user.id).maybeSingle()
  if (!assessment) notFound()
  const [{ data: paper }, { data: questions }] = await Promise.all([
    supabase.from('question_papers').select('subject,class_level,exam_type,duration_minutes,total_marks,owner_id').eq('id', assessment.paper_id).eq('owner_id', user.id).maybeSingle(),
    supabase.from('questions').select('id,question_text,question_type,options,marks,section_heading,source_position').eq('paper_id', assessment.paper_id).eq('owner_id', user.id).eq('approval_status', 'approved').order('source_position', { ascending: true, nullsFirst: false }).order('created_at').order('id'),
  ])
  if (!paper || paper.owner_id !== user.id || !questions?.length) notFound()
  return <PrintableAssessment title={assessment.title} subject={paper.subject} classLevel={paper.class_level} examType={paper.exam_type} durationMinutes={paper.duration_minutes} totalMarks={paper.total_marks} questions={questions} />
}
