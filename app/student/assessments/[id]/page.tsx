import { notFound, redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { StudentQuiz } from './quiz'

type Props = { params: Promise<{ id: string }> }

export default async function StudentQuizPage({ params }: Props) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const session = await getStudentSession()
  if (!session) redirect('/student/login')
  const admin = createAdminClient()
  const [{ data: student }, { data: assignment }, { data: assessment }, { data: attempt }] = await Promise.all([
    admin.from('students').select('id,owner_id,is_active').eq('id', session.studentId).maybeSingle(), 
    admin.from('assessment_assignments').select('id').eq('assessment_id', id).eq('student_id', session.studentId).maybeSingle(),
    admin.from('assessments').select('id,owner_id,title,paper_id,status').eq('id', id).maybeSingle(), 
    admin.from('student_attempts').select('id,status,started_at,paused_seconds').eq('assessment_id', id).eq('student_id', session.studentId).maybeSingle(),
  ])
  if (!student?.is_active) redirect('/student/login')
  if (!assignment || !assessment || !attempt || assessment.owner_id !== student.owner_id) notFound()
  if (attempt.status !== 'in_progress') redirect('/student/assessments')
  const [{ data: paper }, { data: questions }, { data: responses }, { data: messages }] = await Promise.all([
    admin.from('question_papers').select('duration_minutes,owner_id').eq('id', assessment.paper_id).maybeSingle(), 
    admin.from('questions').select('id,question_text,question_type,options,marks').eq('owner_id', assessment.owner_id).eq('paper_id', assessment.paper_id).eq('approval_status', 'approved').order('created_at', { ascending: true }),
    admin.from('student_responses').select('question_id,response').eq('attempt_id', attempt.id),
    admin.from('assessment_messages').select('id,sender_role,body,created_at').eq('assessment_id', id).eq('student_id', session.studentId).eq('owner_id', student.owner_id).order('created_at', { ascending: true }).limit(100),
  ])
  if (!questions?.length || paper?.owner_id !== assessment.owner_id) notFound()
  return <StudentQuiz assessmentId={id} title={assessment.title} durationMinutes={paper?.duration_minutes ?? 60} startedAt={attempt.started_at} pausedSeconds={attempt.paused_seconds ?? 0} questions={questions} initialResponses={responses ?? []} initialMessages={messages ?? []} />
}
