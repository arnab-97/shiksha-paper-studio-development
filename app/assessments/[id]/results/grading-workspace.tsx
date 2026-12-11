'use client'

import { useState } from 'react'
import { Check, FileText, LoaderCircle, Save, Sparkles } from 'lucide-react'
import { AssessmentMessages } from '@/app/student/assessments/assessment-messages'
import { TeacherResultAnalysis } from './teacher-result-analysis'
import type { ResultAnalysis } from '@/lib/result-analysis'

type Question = { id: string; question_text: string; question_type: string; correct_answer: string | null; marking_scheme: string | null; marks: number }
type ResponseItem = { question_id: string; response: unknown; awarded_marks: number | null; feedback: string | null }
type Suggestion = { suggested_marks: number; faults: string[]; feedback: string; confidence: 'low' | 'medium' | 'high' }
type Review = { id: string; status: 'draft' | 'accepted'; ai_analysis: ResultAnalysis; teacher_analysis: ResultAnalysis | null; teacher_note: string | null }
type Attempt = { id: string; status: string; score: number | null; focus_events: number; student: { id: string; full_name: string; student_id: string } | null; responses: ResponseItem[]; messages: Array<{ id: string; sender_role: 'student' | 'teacher'; body: string; created_at: string }>; resultReview: Review | null }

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

export function GradingWorkspace({ assessmentId, questions, attempts, analysis }: { assessmentId: string; questions: Question[]; attempts: Attempt[]; analysis: Analysis }) {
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
    const payload = questions.map(question => ({ questionId: question.id, awardedMarks: Number(grades[attempt.id]?.[question.id]?.marks ?? 0), feedback: grades[attempt.id]?.[question.id]?.feedback ?? '' }))
    if (payload.some((item, index) => !Number.isFinite(item.awardedMarks) || item.awardedMarks < 0 || item.awardedMarks > Number(questions[index].marks))) {
      setStatus(previous => ({ ...previous, [attempt.id]: 'Check marks and try again.' }))
      return
    }
    try {
      const response = await fetch(`/api/assessments/${assessmentId}/grade`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ attemptId: attempt.id, grades: payload }) })
      const result = await response.json().catch(() => ({}))
      setStatus(previous => ({ ...previous, [attempt.id]: response.ok ? `Saved · ${result.score} marks${result.complete ? ' · grading complete' : ' · more answers need grading'}` : result.error ?? 'Could not save grades.' }))
    } catch {
      setStatus(previous => ({ ...previous, [attempt.id]: 'Connection problem: grades were not confirmed as saved. Check your connection and retry.' }))
    }
  }

  if (!attempts.length) return <div className="module-empty"><h3>No student attempts yet</h3><p>Attempts appear after assigned students start the assessment.</p></div>
  return <div className="grading-workspace"><section className="grading-analysis"><div className="grading-analysis-heading"><div><span className="eyebrow">CLASS PERFORMANCE</span><h2>Results overview</h2><p>Scores include saved teacher marks. AI suggestions never change scores until a teacher applies and saves them.</p></div></div><div className="grading-summary-grid"><article><span>Assigned attempts</span><strong>{analysis.attemptsCount}</strong></article><article><span>Submitted</span><strong>{analysis.submittedCount}</strong></article><article><span>Fully graded</span><strong>{analysis.gradedCount}</strong></article><article><span>Average score</span><strong>{analysis.averageScore === null ? '—' : `${analysis.averageScore.toFixed(1)} / ${analysis.totalMarks}`}</strong></article></div>{analysis.questionAnalysis.length > 0 && <div className="question-performance-list"><h3>Question performance</h3>{analysis.questionAnalysis.map((item, index) => <div className="question-performance" key={item.id}><div><strong>Q{index + 1}</strong><span>{item.questionType} · {item.gradedCount} graded</span><b>{item.percentage === null ? 'Not graded' : `${item.percentage}%`}</b></div><progress value={item.percentage ?? 0} max={100} aria-label={`Question ${index + 1} average score`} /></div>)}</div>}<div className="analysis-insights">{analysis.strongestQuestion && <p><strong>Strongest item:</strong> {analysis.strongestQuestion.question.slice(0, 140)} · {analysis.strongestQuestion.percentage}% average</p>}{analysis.focusQuestion && <p><strong>Review item:</strong> {analysis.focusQuestion.question.slice(0, 140)} · {analysis.focusQuestion.percentage}% average</p>}</div></section><div className="grading-attempts">{attempts.map(attempt => <article className="grading-attempt-card" key={attempt.id}><div className="grading-attempt-heading"><div><span className="eyebrow">{attempt.student?.student_id}</span><h2>{attempt.student?.full_name ?? 'Student'}</h2><p>{attempt.status} · {attempt.score ?? '—'} marks so far{attempt.focus_events > 0 ? ` · ${attempt.focus_events} tab switch${attempt.focus_events === 1 ? '' : 'es'} recorded` : ''}</p></div><span className={`status-pill status-${attempt.status}`}>{attempt.status}</span></div>{questions.map((question, index) => {
    const response = attempt.responses.find(item => item.question_id === question.id)
    const value = grades[attempt.id]?.[question.id] ?? { marks: '', feedback: '' }
    const reviewable = attempt.status === 'submitted' || attempt.status === 'evaluated'
    const suggestionKey = `${attempt.id}:${question.id}`
    const review = suggestions[suggestionKey]
    return <section className="grading-question" key={question.id}><div><span className="eyebrow">QUESTION {index + 1} · {question.marks} marks</span><h3>{question.question_text}</h3><Answer response={response?.response} />{question.correct_answer && <p className="grading-key"><strong>Answer key:</strong> {question.correct_answer}</p>}{question.marking_scheme && <p className="grading-key"><strong>Marking guidance:</strong> {question.marking_scheme}</p>}</div><div className="grading-controls"><button className="secondary-button ai-suggest-button" type="button" onClick={() => void suggest(attempt, question)} disabled={!reviewable || review?.loading}><Sparkles size={14} />{!reviewable ? 'Available after submission' : review?.loading ? 'Reviewing answer…' : 'Suggest with AI'}</button>{review?.error && <p className="form-error" role="alert">{review.error}</p>}{review?.result && <div className="ai-suggestion" role="status"><div><strong>AI suggestion</strong><span>{review.result.confidence} confidence · teacher decides</span></div><b>{review.result.suggested_marks} / {question.marks}</b>{review.result.faults.length > 0 && <ul>{review.result.faults.map((fault, faultIndex) => <li key={faultIndex}>{fault}</li>)}</ul>}<p>{review.result.feedback}</p><button className="text-button" type="button" onClick={() => applySuggestion(attempt.id, question.id, review.result!)}>Use suggestion as draft</button></div>}<label className="form-field">Marks<input type="number" min="0" max={question.marks} step="0.25" value={value.marks} disabled={!reviewable} onChange={event => setGrades(current => ({ ...current, [attempt.id]: { ...current[attempt.id], [question.id]: { ...value, marks: event.target.value } } }))} /></label><label className="form-field">Feedback<textarea rows={2} maxLength={2000} value={value.feedback} disabled={!reviewable} onChange={event => setGrades(current => ({ ...current, [attempt.id]: { ...current[attempt.id], [question.id]: { ...value, feedback: event.target.value } } }))} /></label></div></section>
  })}<TeacherResultAnalysis assessmentId={assessmentId} attemptId={attempt.id} initialReview={attempt.resultReview} />{attempt.student && <AssessmentMessages assessmentId={assessmentId} role="teacher" studentId={attempt.student.id} initialMessages={attempt.messages} />}<div className="grading-submit-row"><span role="status">{status[attempt.id] ?? ''}</span><button className="primary-button" type="button" onClick={() => save(attempt)} disabled={attempt.status === 'in_progress'}><Save size={14} /> Save grades</button></div></article>)}</div></div>
}
