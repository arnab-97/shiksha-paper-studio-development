import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, BookOpenCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { PaperReviewWorkspace } from './review-workspace'
import { CreateStudentAssessmentForm } from './create-student-assessment'

type Props = { params: Promise<{ id: string }> }

export default async function PaperReviewPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: paper }, { data: textbooks }, { data: questions }] = await Promise.all([
    supabase.from('question_papers').select('id,title,board,class_level,subject,exam_type,total_marks,duration_minutes,status,question_count').eq('id', id).eq('owner_id', user.id).single(),
    supabase.from('textbooks').select('id,title,board,class_level,subject,medium,page_count,status').eq('owner_id', user.id).eq('status', 'ready').order('created_at', { ascending: false }),
    supabase.from('questions').select('id,question_text,question_type,options,correct_answer,explanation,marking_scheme,marks,difficulty,chapter,topic,source_page,source_position,section_heading,learning_objective,approval_status,verification_status').eq('owner_id', user.id).eq('paper_id', id).order('source_position', { ascending: true, nullsFirst: false }).order('created_at').order('id'),
  ])
  if (!paper) notFound()
  const { data: eligibleStudents } = paper.status === 'approved'
    ? await supabase.from('students').select('id,full_name,student_id,section').eq('owner_id', user.id).eq('class_level', paper.class_level).eq('is_active', true).order('full_name')
    : { data: [] as { id: string; full_name: string; student_id: string; section: string }[] }

  return <main className="editor-page">
    <header className="editor-topbar"><Link className="editor-brand brand-lockup" href="/"><span className="brand-symbol"><BookOpenCheck size={18} /></span><span>shiksha<span className="brand-muted">.studio</span></span></Link><Link className="back-link" href="/"><ArrowLeft size={15} /> Back to workspace</Link></header>
    <div className="editor-content"><div className="editor-heading"><div><span className="eyebrow">{paper.board.toUpperCase()} · CLASS {paper.class_level} · {paper.subject.toUpperCase()}</span><h1>{paper.title}</h1><p>{paper.exam_type} <span>·</span> {paper.total_marks} marks <span>·</span> {paper.duration_minutes} minutes</p></div><span className={`status-pill status-${paper.status}`}>{paper.status}</span></div><PaperReviewWorkspace paper={paper} textbooks={textbooks ?? []} initialQuestions={questions ?? []} />{paper.status === 'approved' && <CreateStudentAssessmentForm paper={paper} students={eligibleStudents ?? []} />}</div>
  </main>
}
