import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, BookOpenCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { GradingWorkspace } from './grading-workspace'

type Props = { params: Promise<{ id: string }> }

export default async function AssessmentResultsPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: assessment } = await supabase.from('assessments').select('id,title,paper_id,status,results_released').eq('id', id).eq('owner_id', user.id).maybeSingle()
  if (!assessment) notFound()
  const [{ data: questions }, { data: attempts }] = await Promise.all([
    supabase.from('questions').select('id,question_text,question_type,correct_answer,marking_scheme,marks').eq('owner_id', user.id).eq('paper_id', assessment.paper_id).eq('approval_status', 'approved').order('created_at', { ascending: true }),
    supabase.from('student_attempts').select('id,student_id,status,score,submitted_at').eq('assessment_id', id).order('submitted_at', { ascending: true }),
  ])
  const studentIds = [...new Set((attempts ?? []).map(attempt => attempt.student_id))]
  const attemptIds = (attempts ?? []).map(attempt => attempt.id)
  const [{ data: students }, { data: responses }] = await Promise.all([
    studentIds.length ? supabase.from('students').select('id,full_name,student_id').eq('owner_id', user.id).in('id', studentIds) : Promise.resolve({ data: [] as { id: string; full_name: string; student_id: string }[] }),
    attemptIds.length ? supabase.from('student_responses').select('attempt_id,question_id,response,awarded_marks,feedback').in('attempt_id', attemptIds) : Promise.resolve({ data: [] as { attempt_id: string; question_id: string; response: unknown; awarded_marks: number | null; feedback: string | null }[] }),
  ])
  const studentById = new Map((students ?? []).map(student => [student.id, student]))
  const responsesByAttempt = new Map<string, typeof responses>()
  for (const response of responses ?? []) responsesByAttempt.set(response.attempt_id, [...(responsesByAttempt.get(response.attempt_id) ?? []), response])
  const graderAttempts = (attempts ?? []).map(attempt => ({ ...attempt, student: studentById.get(attempt.student_id) ?? null, responses: responsesByAttempt.get(attempt.id) ?? [] }))

  return <main className="editor-page"><header className="editor-topbar"><Link className="editor-brand brand-lockup" href="/"><span className="brand-symbol"><BookOpenCheck size={18} /></span><span>shiksha<span className="brand-muted">.studio</span></span></Link><Link className="back-link" href="/"><ArrowLeft size={15} /> Back to workspace</Link></header><div className="editor-content"><div className="editor-heading"><div><span className="eyebrow">ONLINE ASSESSMENT · {assessment.status.toUpperCase()}</span><h1>{assessment.title} results</h1><p>Review responses and grade written answers before releasing scores.</p></div>{assessment.results_released && <span className="status-pill status-approved">Results released</span>}</div><GradingWorkspace assessmentId={id} questions={questions ?? []} attempts={graderAttempts} /></div></main>
}
