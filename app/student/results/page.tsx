import { redirect } from 'next/navigation'
import Link from 'next/link'
import { FileCheck2, FolderOpen, Zap } from 'lucide-react'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { resultAnalysisSchema, type ResultAnalysis } from '@/lib/result-analysis'
import { PRACTICE_SET_FIELDS, practiceSetForStudent, type StudentPracticeSet } from '@/lib/student-practice'
import { StudentPortalHeader } from '../student-portal-header'
import { StudentResultCard } from './student-result-card'
import { StudentResultsOverview } from './student-results-overview'

export const metadata = { title: 'My results | shiksha.studio', description: 'Download released assessment reports and review teacher feedback and practice.' }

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
  const released = (attempts ?? []).filter(row => row.status === 'evaluated' && row.score !== null && assessmentById.has(row.assessment_id))
  const releasedIds = released.map(row => row.id)
  const [{ data: questionRows }, { data: responseRows }, { data: reviewRows }, { data: practiceRows }, { data: usageRows, error: usageError }] = await Promise.all([
    paperIds.length ? admin.from('questions').select('id,paper_id,question_text,marks').eq('owner_id', student.owner_id).eq('approval_status', 'approved').in('paper_id', paperIds).order('created_at').order('id') : Promise.resolve({ data: [] as { id: string; paper_id: string; question_text: string; marks: number }[] }),
    releasedIds.length ? admin.from('student_responses').select('attempt_id,question_id,awarded_marks,feedback').in('attempt_id', releasedIds) : Promise.resolve({ data: [] as { attempt_id: string; question_id: string; awarded_marks: number | null; feedback: string | null }[] }),
    releasedIds.length ? admin.from('student_result_reviews').select('attempt_id,assessment_id,teacher_analysis,teacher_note').eq('owner_id', student.owner_id).eq('student_id', student.id).eq('status', 'accepted').in('attempt_id', releasedIds) : Promise.resolve({ data: [] as { attempt_id: string; assessment_id: string; teacher_analysis: unknown; teacher_note: string | null }[] }),
    releasedIds.length ? admin.from('practice_sets').select(`attempt_id,${PRACTICE_SET_FIELDS}`).eq('owner_id', student.owner_id).eq('student_id', student.id).in('attempt_id', releasedIds).order('created_at', { ascending: false }) : Promise.resolve({ data: [] as Array<Parameters<typeof practiceSetForStudent>[0] & { attempt_id: string }> }),
    releasedIds.length ? admin.from('student_practice_usage').select('attempt_id,sets_used').in('attempt_id', releasedIds) : Promise.resolve({ data: [] as { attempt_id: string; sets_used: number }[], error: null }),
  ])
  const questionsByPaper = new Map<string, NonNullable<typeof questionRows>>()
  for (const question of questionRows ?? []) questionsByPaper.set(question.paper_id, [...(questionsByPaper.get(question.paper_id) ?? []), question])
  const responseByKey = new Map((responseRows ?? []).map(response => [`${response.attempt_id}:${response.question_id}`, response]))
  const insightsByAttempt = new Map<string, { assessmentId: string; analysis: ResultAnalysis; teacherNote: string | null }>()
  for (const review of reviewRows ?? []) {
    const parsed = resultAnalysisSchema.safeParse(review.teacher_analysis)
    if (parsed.success) insightsByAttempt.set(review.attempt_id, { assessmentId: review.assessment_id, analysis: parsed.data, teacherNote: review.teacher_note })
  }
  const practiceByAttempt = new Map<string, StudentPracticeSet>()
  for (const practice of practiceRows ?? []) {
    const current = practiceByAttempt.get(practice.attempt_id)
    if (!current || (current.completedAt && !practice.completed_at)) practiceByAttempt.set(practice.attempt_id, practiceSetForStudent(practice))
  }
  const usageByAttempt = new Map((usageRows ?? []).map(row => [row.attempt_id, row.sets_used]))

  return <div className="portal-page font-sans">
    <StudentPortalHeader studentName={student.full_name} current="results" />
    <main id="student-main" tabIndex={-1} className="portal-container portal-results">
      <section className="portal-hero" aria-labelledby="results-heading">
        <div>
          <span className="portal-eyebrow">Student workspace</span>
          <h1 id="results-heading" className="portal-title">My <em>Results.</em></h1>
          <p className="portal-lede">See your marks, read teacher feedback, and find out what to practise next.</p>
        </div>
      </section>
      {released.length ? <StudentResultsOverview reports={released.map(attempt => {
        const assessment = assessmentById.get(attempt.assessment_id)!
        const paper = paperById.get(assessment.paper_id)
        return { subject: paper?.subject ?? null, submittedAt: attempt.submitted_at, score: Number(attempt.score), totalMarks: paper?.total_marks ?? null }
      })}>
        {released.map(attempt => {
          const assessment = assessmentById.get(attempt.assessment_id)!
          const paper = paperById.get(assessment.paper_id)
          const review = insightsByAttempt.get(attempt.id)
          const questions = (questionsByPaper.get(assessment.paper_id) ?? []).map(question => ({ ...question, response: responseByKey.get(`${attempt.id}:${question.id}`) }))
          return <div key={attempt.id} id={`assessment-result-${assessment.id}`} tabIndex={-1}><StudentResultCard
            attemptId={attempt.id}
            title={assessment.title}
            subject={paper?.subject ?? null}
            submittedAt={attempt.submitted_at}
            score={Number(attempt.score)}
            totalMarks={paper?.total_marks ?? null}
            questions={questions}
            insight={review && review.assessmentId === assessment.id ? review : null}
            practice={practiceByAttempt.get(attempt.id) ?? null}
            setsUsed={usageError ? null : usageByAttempt.get(attempt.id) ?? 0}
          /></div>
        })}
      </StudentResultsOverview> : (
        <div className="studio-results-empty">
          <dl className="studio-result-summary" aria-label="Results summary">
            <div className="studio-panel"><dt>Average score</dt><dd>Awaiting scores</dd></div>
            <div className="studio-panel"><dt>Recent release</dt><dd>No releases yet</dd></div>
            <div className="studio-panel"><dt>Next focus area</dt><dd>Awaiting feedback</dd></div>
          </dl>
          <section className="portal-empty" aria-labelledby="results-empty-heading">
            <span className="portal-card-icon" aria-hidden="true"><FileCheck2 size={20} /></span>
            <h2 id="results-empty-heading">No results released yet</h2>
            <p>Your results will appear here as soon as your teacher releases them. Keep your skills fresh in the meantime.</p>
            <div className="studio-empty-actions"><Link className="portal-button" href="/student/sprint"><Zap size={16} aria-hidden="true" /> Daily Sprint</Link><Link className="portal-button portal-button-secondary" href="/student/resources"><FolderOpen size={16} aria-hidden="true" /> Shared Resources</Link></div>
          </section>
        </div>
      )}
    </main>
  </div>
}
