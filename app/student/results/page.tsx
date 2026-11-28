import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BookOpenCheck, FileCheck2 } from 'lucide-react'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'

export const metadata = { title: 'My results | shiksha.studio', description: 'View released assessment results.' }

export default async function StudentResultsPage() {
  const session = await getStudentSession()
  if (!session) redirect('/student/login')
  const admin = createAdminClient()
  const [{ data: student }, { data: attempts }] = await Promise.all([
    admin.from('students').select('id,owner_id,full_name,is_active').eq('id', session.studentId).maybeSingle(), 
    admin.from('student_attempts').select('id,assessment_id,status,score,submitted_at').eq('student_id', session.studentId).order('submitted_at', { ascending: false }),
  ])
  if (!student?.is_active) redirect('/student/login')
  const assessmentIds = [...new Set((attempts ?? []).map(row => row.assessment_id))]
  const { data: assessments } = assessmentIds.length ? await admin.from('assessments').select('id,title,paper_id,owner_id,results_released').in('id', assessmentIds).eq('owner_id', student.owner_id).eq('results_released', true) : { data: [] as { id: string; title: string; paper_id: string; results_released: boolean }[] }
  const paperIds = [...new Set((assessments ?? []).map(row => row.paper_id))]
  const { data: papers } = paperIds.length ? await admin.from('question_papers').select('id,total_marks,subject,owner_id').in('id', paperIds).eq('owner_id', student.owner_id) : { data: [] as { id: string; total_marks: number; subject: string }[] }
  const assessmentById = new Map((assessments ?? []).map(row => [row.id, row]))
  const paperById = new Map((papers ?? []).map(row => [row.id, row]))
  const released = (attempts ?? []).filter(row => assessmentById.has(row.assessment_id))
  const releasedIds = released.map(row => row.id)
  const [{ data: questionRows }, { data: responseRows }] = await Promise.all([
    paperIds.length ? admin.from('questions').select('id,paper_id,question_text,marks').eq('owner_id', student.owner_id).eq('approval_status', 'approved').in('paper_id', paperIds) : Promise.resolve({ data: [] as { id: string; paper_id: string; question_text: string; marks: number }[] }),
    releasedIds.length ? admin.from('student_responses').select('attempt_id,question_id,awarded_marks,feedback').in('attempt_id', releasedIds) : Promise.resolve({ data: [] as { attempt_id: string; question_id: string; awarded_marks: number | null; feedback: string | null }[] }),
  ])
  const questionsByPaper = new Map<string, NonNullable<typeof questionRows>>()
  for (const question of questionRows ?? []) questionsByPaper.set(question.paper_id, [...(questionsByPaper.get(question.paper_id) ?? []), question])
  const responseByKey = new Map((responseRows ?? []).map(response => [`${response.attempt_id}:${response.question_id}`, response]))
  return <main className="student-portal"><header className="student-portal-header"><Link href="/student/assessments" className="brand-lockup"><span className="brand-symbol"><BookOpenCheck size={18} /></span><span>shiksha<span className="brand-muted">.studio</span></span></Link><Link className="text-button" href="/student/assessments">My assessments <span aria-hidden="true">→</span></Link></header><div className="student-portal-content"><span className="eyebrow">STUDENT WORKSPACE</span><h1>Assessment results</h1><p className="student-portal-intro">Results appear here after your educator releases them.</p>{released.length ? <div className="student-results-list">{released.map(attempt => { const assessment = assessmentById.get(attempt.assessment_id)!; const paper = paperById.get(assessment.paper_id); return <article className="student-result-card" key={attempt.id}><span className="student-assessment-icon"><FileCheck2 size={18} /></span><div><h2>{assessment.title}</h2><p>{paper?.subject} · Submitted {attempt.submitted_at ? new Date(attempt.submitted_at).toLocaleDateString('en-IN') : '—'}</p></div><strong>{attempt.score ?? 'Pending'}{attempt.score !== null ? ` / ${paper?.total_marks ?? '—'}` : ''}</strong><details className="student-result-details"><summary>Review marks and feedback</summary><ul>{(questionsByPaper.get(assessment.paper_id) ?? []).map((question, index) => { const response = responseByKey.get(`${attempt.id}:${question.id}`); return <li key={question.id}><div><strong>Question {index + 1}</strong><span>{response?.awarded_marks ?? '—'} / {question.marks} marks</span></div><p>{question.question_text}</p>{response?.feedback && <small>{response.feedback}</small>}</li> })}</ul></details></article>})}</div> : <div className="student-empty"><FileCheck2 size={21} /><h2>No results released yet</h2><p>Your educator will make scores visible when grading is complete.</p></div>}</div></main>
}
