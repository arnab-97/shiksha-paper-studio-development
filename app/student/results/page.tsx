import { redirect } from 'next/navigation'
import { FileCheck2 } from 'lucide-react'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { resultAnalysisSchema, type ResultAnalysis } from '@/lib/result-analysis'
import { StudentPortalHeader } from '../student-portal-header'
import { StudentResultInsights } from './student-result-insights'
import { PracticeSetPanel } from './practice-set-panel'

export const metadata = { title: 'My results | shiksha.studio', description: 'Review released results, teacher feedback, and your next practice steps.' }

type PracticeSetView = {
  id: string
  questions: Array<{ id: string; topic: string; prompt: string; options: string[] }>
  answers: Array<{ questionId: string; answer: string; isCorrect: boolean }>
  score: number | null
  total: number
  completedAt: string | null
  solutions?: Array<{ id: string; correctAnswer: string; explanation: string }>
}

function practiceSetForStudent(row: { id: string; questions: unknown; answers: unknown; score: number | null; total: number; completed_at: string | null }): PracticeSetView {
  const storedQuestions = Array.isArray(row.questions) ? row.questions as Array<Record<string, unknown>> : []
  const completed = Boolean(row.completed_at)
  const questions = storedQuestions.map(question => ({
    id: String(question.id ?? ''),
    topic: String(question.topic ?? 'Practice'),
    prompt: String(question.prompt ?? ''),
    options: Array.isArray(question.options) ? question.options.filter((option): option is string => typeof option === 'string') : [],
  }))
  const storedAnswers = Array.isArray(row.answers) ? row.answers as Array<Record<string, unknown>> : []
  return {
    id: row.id,
    questions,
    answers: completed ? storedAnswers.flatMap(answer => typeof answer.questionId === 'string' && typeof answer.answer === 'string' && typeof answer.isCorrect === 'boolean' ? [{ questionId: answer.questionId, answer: answer.answer, isCorrect: answer.isCorrect }] : []) : [],
    score: row.score,
    total: row.total,
    completedAt: row.completed_at,
    ...(completed ? { solutions: storedQuestions.map(question => ({ id: String(question.id ?? ''), correctAnswer: String(question.correctAnswer ?? ''), explanation: String(question.explanation ?? '') })) } : {}),
  }
}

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
  const { data: assessments } = assessmentIds.length
    ? await admin.from('assessments').select('id,title,paper_id,owner_id,results_released').in('id', assessmentIds).eq('owner_id', student.owner_id).eq('results_released', true)
    : { data: [] as { id: string; title: string; paper_id: string; owner_id: string; results_released: boolean }[] }
  const paperIds = [...new Set((assessments ?? []).map(row => row.paper_id))]
  const { data: papers } = paperIds.length
    ? await admin.from('question_papers').select('id,total_marks,subject,owner_id').in('id', paperIds).eq('owner_id', student.owner_id)
    : { data: [] as { id: string; total_marks: number; subject: string; owner_id: string }[] }
  const assessmentById = new Map((assessments ?? []).map(row => [row.id, row]))
  const paperById = new Map((papers ?? []).map(row => [row.id, row]))
  const released = (attempts ?? []).filter(row => assessmentById.has(row.assessment_id))
  const releasedIds = released.map(row => row.id)
  const [{ data: questionRows }, { data: responseRows }, { data: reviewRows }, { data: practiceRows }] = await Promise.all([
    paperIds.length ? admin.from('questions').select('id,paper_id,question_text,marks').eq('owner_id', student.owner_id).eq('approval_status', 'approved').in('paper_id', paperIds) : Promise.resolve({ data: [] as { id: string; paper_id: string; question_text: string; marks: number }[] }),
    releasedIds.length ? admin.from('student_responses').select('attempt_id,question_id,awarded_marks,feedback').in('attempt_id', releasedIds) : Promise.resolve({ data: [] as { attempt_id: string; question_id: string; awarded_marks: number | null; feedback: string | null }[] }),
    releasedIds.length ? admin.from('student_result_reviews').select('attempt_id,status,teacher_analysis,teacher_note').eq('owner_id', student.owner_id).eq('student_id', student.id).eq('status', 'accepted').in('attempt_id', releasedIds) : Promise.resolve({ data: [] as { attempt_id: string; status: string; teacher_analysis: unknown; teacher_note: string | null }[] }),
    releasedIds.length ? admin.from('practice_sets').select('id,attempt_id,questions,answers,score,total,completed_at,created_at').eq('owner_id', student.owner_id).eq('student_id', student.id).in('attempt_id', releasedIds).order('created_at', { ascending: false }) : Promise.resolve({ data: [] as { id: string; attempt_id: string; questions: unknown; answers: unknown; score: number | null; total: number; completed_at: string | null; created_at: string }[] }),
  ])
  const questionsByPaper = new Map<string, NonNullable<typeof questionRows>>()
  for (const question of questionRows ?? []) questionsByPaper.set(question.paper_id, [...(questionsByPaper.get(question.paper_id) ?? []), question])
  const responseByKey = new Map((responseRows ?? []).map(response => [`${response.attempt_id}:${response.question_id}`, response]))
  const insightsByAttempt = new Map<string, { analysis: ResultAnalysis; teacherNote: string | null }>()
  for (const review of reviewRows ?? []) {
    const parsed = resultAnalysisSchema.safeParse(review.teacher_analysis)
    if (parsed.success) insightsByAttempt.set(review.attempt_id, { analysis: parsed.data, teacherNote: review.teacher_note })
  }
  const practiceByAttempt = new Map<string, PracticeSetView>()
  for (const practice of practiceRows ?? []) {
    if (!practiceByAttempt.has(practice.attempt_id)) practiceByAttempt.set(practice.attempt_id, practiceSetForStudent(practice))
  }

  return <div className="portal-page">
    <StudentPortalHeader studentName={student.full_name} current="results" />
    <main className="portal-container">
      <section className="portal-hero" aria-labelledby="results-heading">
        <div><span className="portal-eyebrow">Student workspace</span><h1 id="results-heading" className="portal-title">Assessment results</h1><p className="portal-lede">See released marks, teacher-reviewed feedback, and what to practise next.</p></div>
      </section>
      {released.length ? <div className="student-results-list">{released.map(attempt => {
        const assessment = assessmentById.get(attempt.assessment_id)!
        const paper = paperById.get(assessment.paper_id)
        const insight = insightsByAttempt.get(attempt.id)
        return <article className="student-result-card" key={attempt.id}>
          <span className="student-assessment-icon"><FileCheck2 size={18} /></span>
          <div><h2>{assessment.title}</h2><p>{paper?.subject} · Submitted {attempt.submitted_at ? new Date(attempt.submitted_at).toLocaleDateString('en-IN') : '—'}</p></div>
          <strong>{attempt.score ?? 'Pending'}{attempt.score !== null ? ` / ${paper?.total_marks ?? '—'}` : ''}</strong>
          <details className="student-result-details"><summary>Review marks and feedback</summary><ul>{(questionsByPaper.get(assessment.paper_id) ?? []).map((question, index) => {
            const response = responseByKey.get(`${attempt.id}:${question.id}`)
            return <li key={question.id}><div><strong>Question {index + 1}</strong><span>{response?.awarded_marks ?? '—'} / {question.marks} marks</span></div><p>{question.question_text}</p>{response?.feedback && <small>{response.feedback}</small>}</li>
          })}</ul></details>
          {insight && <StudentResultInsights analysis={insight.analysis} teacherNote={insight.teacherNote} />}
          {insight && <PracticeSetPanel attemptId={attempt.id} initialSet={practiceByAttempt.get(attempt.id) ?? null} />}
        </article>
      })}</div> : <div className="student-empty"><FileCheck2 size={21} /><h2>No results released yet</h2><p>Your educator will make scores visible when grading is complete.</p></div>}
    </main>
  </div>
}
