import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, BookOpenCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { GradingWorkspace } from './grading-workspace'
import type { ResultAnalysis } from '@/lib/result-analysis'
import { answerSheetPrefix, isStoredAnswerSheet } from '@/lib/answer-sheet'

export const metadata = { title: 'Assessment review | shiksha.studio', description: 'Review submissions, save marks, and approve student learning reports.' }

type Props = { params: Promise<{ id: string }> }

export default async function AssessmentResultsPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: assessment } = await supabase.from('assessments').select('id,title,paper_id,status,results_released').eq('id', id).eq('owner_id', user.id).maybeSingle()
  if (!assessment) notFound()
  const admin = createAdminClient()
  const [{ data: questions }, { data: attempts }, { data: messages }] = await Promise.all([
    supabase.from('questions').select('id,question_text,question_type,correct_answer,marking_scheme,marks').eq('owner_id', user.id).eq('paper_id', assessment.paper_id).eq('approval_status', 'approved').order('source_position', { ascending: true, nullsFirst: false }).order('created_at').order('id'),
    supabase.from('student_attempts').select('id,student_id,status,score,submitted_at,focus_events,answer_sheet_files').eq('assessment_id', id).order('submitted_at', { ascending: true }),
    admin.from('assessment_messages').select('id,student_id,sender_role,body,created_at').eq('assessment_id', id).eq('owner_id', user.id).order('created_at', { ascending: true }).limit(200),
  ])
  const studentIds = [...new Set((attempts ?? []).map(attempt => attempt.student_id))]
  const attemptIds = (attempts ?? []).map(attempt => attempt.id)
  const [{ data: students }, { data: responses }, { data: reviewRows }] = await Promise.all([
    studentIds.length ? supabase.from('students').select('id,full_name,student_id').eq('owner_id', user.id).in('id', studentIds) : Promise.resolve({ data: [] as { id: string; full_name: string; student_id: string }[] }),
    attemptIds.length ? supabase.from('student_responses').select('attempt_id,question_id,response,awarded_marks,feedback').in('attempt_id', attemptIds) : Promise.resolve({ data: [] as { attempt_id: string; question_id: string; response: unknown; awarded_marks: number | null; feedback: string | null }[] }),
    attemptIds.length ? admin.from('student_result_reviews').select('id,attempt_id,status,ai_analysis,teacher_analysis,teacher_note').eq('owner_id', user.id).eq('assessment_id', id).in('attempt_id', attemptIds) : Promise.resolve({ data: [] as { id: string; attempt_id: string; status: string; ai_analysis: unknown; teacher_analysis: unknown; teacher_note: string | null }[] }),
  ])
  const studentById = new Map((students ?? []).map(student => [student.id, student]))
  const reviewByAttempt = new Map((reviewRows ?? []).map(review => [review.attempt_id, {
    id: review.id,
    status: review.status as 'draft' | 'accepted',
    ai_analysis: review.ai_analysis as ResultAnalysis,
    teacher_analysis: review.teacher_analysis as ResultAnalysis | null,
    teacher_note: review.teacher_note,
  }]))
  const messagesByStudent = new Map<string, NonNullable<typeof messages>>()
  for (const message of messages ?? []) messagesByStudent.set(message.student_id, [...(messagesByStudent.get(message.student_id) ?? []), message])
  const signedResponses = await Promise.all((responses ?? []).map(async response => {
    const value = response.response
    if (!value || typeof value !== 'object' || Array.isArray(value)) return response
    const record = value as Record<string, unknown>
    const files = Array.isArray(record.answerFiles) ? record.answerFiles : []
    const answerFiles = await Promise.all(files.map(async file => {
      if (!file || typeof file !== 'object') return null
      const item = file as Record<string, unknown>
      if (typeof item.path !== 'string' || !item.path.startsWith(`${user.id}/assessment-submissions/${id}/`)) return null
      const { data } = await supabase.storage.from('school-textbooks').createSignedUrl(item.path, 60 * 60)
      return data?.signedUrl ? { path: item.path, fileName: typeof item.fileName === 'string' ? item.fileName : 'Answer file', mimeType: typeof item.mimeType === 'string' ? item.mimeType : 'application/octet-stream', signedUrl: data.signedUrl } : null
    }))
    return { ...response, response: { ...record, answerFiles: answerFiles.filter(Boolean) } }
  }))
  const responsesByAttempt = new Map<string, typeof signedResponses>()
  for (const response of signedResponses) responsesByAttempt.set(response.attempt_id, [...(responsesByAttempt.get(response.attempt_id) ?? []), response])
  const graderAttempts = (attempts ?? []).map(({ answer_sheet_files, ...attempt }) => {
    const student = studentById.get(attempt.student_id) ?? null
    const prefix = answerSheetPrefix(user.id, id, attempt.student_id, attempt.id)
    const files: unknown[] = student && ['submitted', 'evaluated'].includes(attempt.status) && Array.isArray(answer_sheet_files) ? answer_sheet_files : []
    const answerSheets = files.filter(file => isStoredAnswerSheet(file, prefix)).map(file => ({ id: file.path.slice(prefix.length), name: file.fileName }))
    return { ...attempt, student, answerSheets, responses: responsesByAttempt.get(attempt.id) ?? [], messages: messagesByStudent.get(attempt.student_id) ?? [], resultReview: reviewByAttempt.get(attempt.id) ?? null }
  })
  const totalMarks = questions?.reduce((sum, question) => sum + Number(question.marks), 0) ?? 0
  const scoredAttempts = (attempts ?? []).filter(attempt => attempt.status === 'evaluated' && attempt.score !== null)
  const averageScore = scoredAttempts.length ? scoredAttempts.reduce((sum, attempt) => sum + Number(attempt.score), 0) / scoredAttempts.length : null
  const questionAnalysis = (questions ?? []).map(question => {
    const graded = (responses ?? []).filter(response => response.question_id === question.id && response.awarded_marks !== null)
    const average = graded.length ? graded.reduce((sum, response) => sum + Number(response.awarded_marks), 0) / graded.length : null
    return { id: question.id, question: question.question_text, questionType: question.question_type, marks: Number(question.marks), average, gradedCount: graded.length, percentage: average === null ? null : Math.round(average / Number(question.marks) * 100) }
  })
  const rankedQuestions = questionAnalysis.filter(item => item.percentage !== null).sort((a, b) => Number(b.percentage) - Number(a.percentage))
  const analysis = { attemptsCount: attempts?.length ?? 0, submittedCount: (attempts ?? []).filter(attempt => attempt.status !== 'in_progress').length, gradedCount: scoredAttempts.length, averageScore, totalMarks, questionAnalysis, strongestQuestion: rankedQuestions[0] ?? null, focusQuestion: rankedQuestions.at(-1) ?? null }

  return (
    <main className="editor-page assessment-review font-sans">
      <header className="editor-topbar">
        <Link className="editor-brand brand-lockup" href="/"><span className="brand-symbol"><BookOpenCheck size={18} aria-hidden="true" /></span><span>shiksha<span className="brand-muted">.studio</span></span></Link>
        <Link className="back-link" href="/"><ArrowLeft size={16} aria-hidden="true" /> Back to workspace</Link>
      </header>
      <div className="editor-content">
        <div className="review-hero">
          <div>
            <span className="review-overline">Assessment review</span>
            <h1 className="text-balance">{assessment.title}</h1>
            <p>Review student responses, save marks, and approve learning reports.</p>
          </div>
          <span className="review-release"><span aria-hidden="true" />{assessment.results_released ? 'Results released' : 'Results not released'}</span>
        </div>
        <GradingWorkspace assessmentId={id} questions={questions ?? []} attempts={graderAttempts} analysis={analysis} />
      </div>
    </main>
  )
}
