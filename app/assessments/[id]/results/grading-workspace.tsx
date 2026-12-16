'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, ClipboardList, FileText, LoaderCircle, Save, Sparkles } from 'lucide-react'
import { AssessmentMessages } from '@/app/student/assessments/assessment-messages'
import { TeacherResultAnalysis } from './teacher-result-analysis'
import type { ResultAnalysis } from '@/lib/result-analysis'
import { QuestionText } from '@/components/question-text'

type Question = { id: string; question_text: string; question_type: string; correct_answer: string | null; marking_scheme: string | null; marks: number }
type ResponseItem = { question_id: string; response: unknown; awarded_marks: number | null; feedback: string | null }
type Suggestion = { suggested_marks: number; faults: string[]; feedback: string; confidence: 'low' | 'medium' | 'high' }
type Review = { id: string; status: 'draft' | 'accepted'; ai_analysis: ResultAnalysis; teacher_analysis: ResultAnalysis | null; teacher_note: string | null }
type Attempt = { id: string; status: string; score: number | null; focus_events: number; student: { id: string; full_name: string; student_id: string } | null; responses: ResponseItem[]; answerSheets: Array<{ id: string; name: string }>; messages: Array<{ id: string; sender_role: 'student' | 'teacher'; body: string; created_at: string }>; resultReview: Review | null }

function Answer({ response }: { response: unknown }) {
  if (response === null || response === undefined) return <p className="grading-answer grading-no-answer">No answer submitted</p>
  const record = response && typeof response === 'object' && !Array.isArray(response) ? response as Record<string, unknown> : null
  const text = typeof response === 'string' ? response : typeof record?.text === 'string' ? record.text : ''
  const files = Array.isArray(record?.answerFiles) ? record.answerFiles : []
  return <div className="grading-answer-wrap">{text ? <p className="grading-answer">{text}</p> : !files.length && <p className="grading-answer grading-no-answer">No answer submitted</p>}{files.map((file, index) => {
    if (!file || typeof file !== 'object') return null
    const item = file as Record<string, unknown>
    if (typeof item.signedUrl !== 'string') return null
    const name = typeof item.fileName === 'string' ? item.fileName : `Answer file ${index + 1}`
    return item.mimeType === 'application/pdf'
      ? <a className="grading-file-link" href={item.signedUrl} target="_blank" rel="noreferrer" key={String(item.path)}><FileText size={15} />{name} · Open PDF</a>
      : <a className="grading-image-link" href={item.signedUrl} target="_blank" rel="noreferrer" key={String(item.path)}><img src={item.signedUrl} alt={`Handwritten answer attachment: ${name}`} /><span>{name}</span></a>
  })}</div>
}

type Analysis = { attemptsCount: number; submittedCount: number; gradedCount: number; averageScore: number | null; totalMarks: number; questionAnalysis: Array<{ id: string; question: string; questionType: string; marks: number; average: number | null; gradedCount: number; percentage: number | null }>; strongestQuestion: { id: string; question: string; questionType: string; percentage: number | null } | null; focusQuestion: { id: string; question: string; questionType: string; percentage: number | null } | null }

const attemptStatus: Record<string, string> = { in_progress: 'In progress', submitted: 'Needs grading', evaluated: 'Graded' }

export function GradingWorkspace({ assessmentId, questions, attempts, analysis }: { assessmentId: string; questions: Question[]; attempts: Attempt[]; analysis: Analysis }) {
  const router = useRouter()
  const [activeId, setActiveId] = useState(() => attempts.find(attempt => attempt.status === 'submitted')?.id ?? attempts[0]?.id)
  const [savedRevisions, setSavedRevisions] = useState<Record<string, { revision: number; score: number; complete: boolean }>>({})
  const [grades, setGrades] = useState<Record<string, Record<string, { marks: string; feedback: string }>>>(() => Object.fromEntries(attempts.map(attempt => [attempt.id, Object.fromEntries(questions.map(question => {
    const response = attempt.responses.find(item => item.question_id === question.id)
    return [question.id, { marks: response?.awarded_marks === null || response?.awarded_marks === undefined ? '' : String(response.awarded_marks), feedback: response?.feedback ?? '' }]
  }))])))
  const [status, setStatus] = useState<Record<string, string>>({})
  const [suggestions, setSuggestions] = useState<Record<string, { loading?: boolean; error?: string; result?: Suggestion }>>({})

  async function suggest(attempt: Attempt, question: Question) {
    const key = `${attempt.id}:${question.id}`
    setSuggestions(current => ({ ...current, [key]: { loading: true } }))
    try {
      const response = await fetch(`/api/assessments/${assessmentId}/grade/suggest`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ attemptId: attempt.id, questionId: question.id }) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'AI review could not be completed.')
      setSuggestions(current => ({ ...current, [key]: { result } }))
    } catch (error) {
      setSuggestions(current => ({ ...current, [key]: { error: error instanceof Error ? error.message : 'AI review could not be completed.' } }))
    }
  }

  function applySuggestion(attemptId: string, questionId: string, suggestion: Suggestion) {
    setGrades(current => ({ ...current, [attemptId]: { ...current[attemptId], [questionId]: { marks: String(suggestion.suggested_marks), feedback: suggestion.feedback } } }))
  }

  async function save(attempt: Attempt) {
    setStatus(previous => ({ ...previous, [attempt.id]: 'Saving…' }))
    const entries = questions.map(question => ({ question, value: grades[attempt.id]?.[question.id] }))
    const selected = attempt.answerSheets.length ? entries.filter(({ value }) => value?.marks.trim()) : entries
    if (!selected.length) {
      setStatus(previous => ({ ...previous, [attempt.id]: 'Enter marks for at least one question. Type 0 to award zero.' }))
      return
    }
    const payload = selected.map(({ question, value }) => ({ questionId: question.id, awardedMarks: Number(value?.marks ?? 0), feedback: value?.feedback ?? '' }))
    if (payload.some((item, index) => !Number.isFinite(item.awardedMarks) || item.awardedMarks < 0 || item.awardedMarks > Number(selected[index].question.marks))) {
      setStatus(previous => ({ ...previous, [attempt.id]: 'Check marks and try again.' }))
      return
    }
    try {
      const response = await fetch(`/api/assessments/${assessmentId}/grade`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ attemptId: attempt.id, grades: payload }) })
      const result = await response.json().catch(() => ({}))
      setStatus(previous => ({ ...previous, [attempt.id]: response.ok ? `Saved · ${result.score} marks${result.complete ? ' · grading complete' : ' · more answers need grading'}` : result.error ?? 'Could not save grades.' }))
      if (response.ok) {
        setSavedRevisions(previous => ({ ...previous, [attempt.id]: { revision: (previous[attempt.id]?.revision ?? 0) + 1, score: result.score, complete: result.complete } }))
        router.refresh()
      }
    } catch {
      setStatus(previous => ({ ...previous, [attempt.id]: 'Connection problem: grades were not confirmed as saved. Check your connection and retry.' }))
    }
  }

  if (!attempts.length) return <div className="module-empty"><h3>No student attempts yet</h3><p>Attempts appear after assigned students start the assessment.</p></div>
  const activeAttemptId = attempts.find(attempt => attempt.id === activeId)?.id ?? attempts[0].id
  const statusFor = (attempt: Attempt) => savedRevisions[attempt.id] ? (savedRevisions[attempt.id].complete ? 'evaluated' : 'submitted') : attempt.status
  return <div className="grading-workspace">
    <section className="review-overview" aria-label="Class performance">
      <div className="review-metrics">
        <div><span>Started</span><strong>{analysis.attemptsCount}</strong></div>
        <div><span>Submitted</span><strong>{analysis.submittedCount}</strong></div>
        <div><span>Fully graded</span><strong>{analysis.gradedCount}</strong></div>
        <div><span>Average score</span><strong>{analysis.averageScore === null ? '—' : <>{analysis.averageScore.toFixed(1)} <small>/ {analysis.totalMarks}</small></>}</strong></div>
      </div>
      {analysis.questionAnalysis.length > 0 && <details className="review-performance">
        <summary>Class performance by question <ChevronDown size={16} aria-hidden="true" /></summary>
        <div className="question-performance-list">
          {analysis.questionAnalysis.map((item, index) => <div className="question-performance" key={item.id}>
            <div><strong>Q{index + 1}</strong><span>{item.questionType.replaceAll('_', ' ')} · {item.gradedCount} graded</span><b>{item.percentage === null ? 'Not graded' : `${item.percentage}%`}</b></div>
            {item.percentage !== null && <progress value={item.percentage} max={100} aria-label={`Question ${index + 1} average score`} />}
          </div>)}
        </div>
        <div className="analysis-insights">
          {analysis.strongestQuestion && <p><strong>Strongest item:</strong> {analysis.strongestQuestion.question.slice(0, 140)} · {analysis.strongestQuestion.percentage}% average</p>}
          {analysis.focusQuestion && <p><strong>Review item:</strong> {analysis.focusQuestion.question.slice(0, 140)} · {analysis.focusQuestion.percentage}% average</p>}
        </div>
      </details>}
    </section>
    <div className="review-desk">
      <aside className="review-queue" aria-labelledby="review-queue-title">
        <div className="review-queue-heading"><ClipboardList size={19} aria-hidden="true" /><h2 id="review-queue-title">Student attempts</h2></div>
        <label className="review-queue-field">Choose a student
          <select value={activeAttemptId} onChange={event => setActiveId(event.target.value)}>
            {attempts.map(attempt => <option key={attempt.id} value={attempt.id}>{attempt.student?.full_name ?? 'Student'}{attempt.student?.student_id ? ` (${attempt.student.student_id})` : ''} · {attemptStatus[statusFor(attempt)] ?? statusFor(attempt)}</option>)}
          </select>
        </label>
        <p>Only saved grades count toward results. AI suggestions are drafts until you apply and save them.</p>
      </aside>
      <div className="grading-attempts">{attempts.map(attempt => {
        const saved = savedRevisions[attempt.id]
        const currentStatus = statusFor(attempt)
        const score = saved?.score ?? attempt.score
        const saving = status[attempt.id] === 'Saving…'
        return <article className="grading-attempt-card" key={attempt.id} hidden={attempt.id !== activeAttemptId} aria-labelledby={`review-student-${attempt.id}`}>
          <div className="grading-attempt-heading">
            <div><span className="review-overline">{attempt.student?.student_id ? `Student ID · ${attempt.student.student_id}` : 'Student attempt'}</span><h2 id={`review-student-${attempt.id}`}>{attempt.student?.full_name ?? 'Student'}</h2><p>{score === null ? 'No marks yet' : `${score} / ${analysis.totalMarks} marks`}{attempt.focus_events > 0 ? ` · ${attempt.focus_events} tab switch${attempt.focus_events === 1 ? '' : 'es'} recorded` : ''}</p></div>
            <span className="review-attempt-status" data-status={currentStatus}>{attemptStatus[currentStatus] ?? currentStatus}</span>
          </div>
          {attempt.answerSheets.length > 0 && <section className="flex flex-col gap-3 rounded-lg border border-border bg-muted p-4" aria-labelledby={`answer-sheets-${attempt.id}`}>
            <h3 className="font-semibold" id={`answer-sheets-${attempt.id}`}>Submitted answer sheet</h3>
            <p className="text-sm text-muted-foreground">Use these files to grade each question. Leave ungraded questions blank and type 0 only where you intend to award zero.</p>
            <ul className="flex flex-col gap-2">{attempt.answerSheets.map(file => <li key={file.id}><a className="grading-file-link break-all" href={`/api/assessments/${assessmentId}/answer-sheet?${new URLSearchParams({ attempt: attempt.id, file: file.id })}`}><FileText size={15} aria-hidden="true" />{file.name} · Download</a></li>)}</ul>
          </section>}
          {questions.map((question, index) => {
    const response = attempt.responses.find(item => item.question_id === question.id)
    const value = grades[attempt.id]?.[question.id] ?? { marks: '', feedback: '' }
    const reviewable = currentStatus === 'submitted' || currentStatus === 'evaluated'
    const suggestionKey = `${attempt.id}:${question.id}`
    const review = suggestions[suggestionKey]
    const online = response?.response
    const hasOnlineAnswer = typeof online === 'string' ? Boolean(online.trim()) : online && typeof online === 'object' && (('text' in online && typeof online.text === 'string' && Boolean(online.text.trim())) || ('answerFiles' in online && Array.isArray(online.answerFiles) && online.answerFiles.length > 0))
    const sheetOnly = !hasOnlineAnswer && attempt.answerSheets.length > 0
    return <section className="grading-question" key={question.id}><div><span className="eyebrow">QUESTION {index + 1} · {question.marks} marks</span><h3><QuestionText text={question.question_text} /></h3>{sheetOnly ? <p className="grading-answer grading-no-answer">No online answer. Check the submitted answer sheet above.</p> : <Answer response={response?.response} />}{question.correct_answer && <p className="grading-key"><strong>Answer key:</strong> {question.correct_answer}</p>}{question.marking_scheme && <p className="grading-key"><strong>Marking guidance:</strong> {question.marking_scheme}</p>}</div><div className="grading-controls"><button className="secondary-button ai-suggest-button" type="button" onClick={() => void suggest(attempt, question)} disabled={!reviewable || sheetOnly || review?.loading}><Sparkles size={14} />{sheetOnly ? 'Grade from the answer sheet' : !reviewable ? 'Available after submission' : review?.loading ? 'Reviewing answer…' : 'Suggest with AI'}</button>{review?.error && <p className="form-error" role="alert">{review.error}</p>}{review?.result && <div className="ai-suggestion" role="status"><div><strong>AI suggestion</strong><span>{review.result.confidence} confidence · teacher decides</span></div><b>{review.result.suggested_marks} / {question.marks}</b>{review.result.faults.length > 0 && <ul>{review.result.faults.map((fault, faultIndex) => <li key={faultIndex}>{fault}</li>)}</ul>}<p>{review.result.feedback}</p><button className="text-button" type="button" onClick={() => applySuggestion(attempt.id, question.id, review.result!)}>Use suggestion as draft</button></div>}<label className="form-field">Marks<input type="number" min="0" max={question.marks} step="0.25" value={value.marks} disabled={!reviewable || saving} onChange={event => setGrades(current => ({ ...current, [attempt.id]: { ...current[attempt.id], [question.id]: { ...value, marks: event.target.value } } }))} /></label><label className="form-field">Feedback<textarea rows={2} maxLength={2000} value={value.feedback} disabled={!reviewable || saving} onChange={event => setGrades(current => ({ ...current, [attempt.id]: { ...current[attempt.id], [question.id]: { ...value, feedback: event.target.value } } }))} /></label></div></section>
          })}
          <div className="grading-submit-row"><span role="status">{status[attempt.id] ?? ''}</span><button className="primary-button" type="button" onClick={() => void save(attempt)} disabled={currentStatus === 'in_progress' || saving || questions.length === 0}>{saving ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}{saving ? 'Saving grades…' : 'Save grades'}</button></div>
          {currentStatus === 'evaluated' ? <TeacherResultAnalysis key={saved?.revision ?? 0} assessmentId={assessmentId} attemptId={attempt.id} initialReview={saved ? null : attempt.resultReview} disabled={saving} /> : <p className="review-report-pending">The learning report becomes available after this attempt is fully graded.</p>}
          {attempt.id === activeAttemptId && attempt.student && <AssessmentMessages assessmentId={assessmentId} role="teacher" studentId={attempt.student.id} initialMessages={attempt.messages} key={attempt.id} />}
        </article>
      })}</div>
    </div>
  </div>
}
