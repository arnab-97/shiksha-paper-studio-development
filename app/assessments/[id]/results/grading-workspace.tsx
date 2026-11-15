'use client'

import { useState } from 'react'
import { Check, LoaderCircle, Save } from 'lucide-react'

type Question = { id: string; question_text: string; question_type: string; correct_answer: string | null; marking_scheme: string | null; marks: number }
type ResponseItem = { question_id: string; response: unknown; awarded_marks: number | null; feedback: string | null }
type Attempt = { id: string; status: string; score: number | null; student: { full_name: string; student_id: string } | null; responses: ResponseItem[] }

function Answer({ response }: { response: unknown }) {
  if (typeof response === 'string') return <p className="grading-answer">{response || 'No answer submitted'}</p>
  if (response === null || response === undefined) return <p className="grading-answer grading-no-answer">No answer submitted</p>
  return <pre className="grading-answer">{JSON.stringify(response, null, 2)}</pre>
}

export function GradingWorkspace({ assessmentId, questions, attempts }: { assessmentId: string; questions: Question[]; attempts: Attempt[] }) {
  const [grades, setGrades] = useState<Record<string, Record<string, { marks: string; feedback: string }>>>(() => Object.fromEntries(attempts.map(attempt => [attempt.id, Object.fromEntries(questions.map(question => {
    const response = attempt.responses.find(item => item.question_id === question.id)
    return [question.id, { marks: response?.awarded_marks === null || response?.awarded_marks === undefined ? '' : String(response.awarded_marks), feedback: response?.feedback ?? '' }]
  }))])))
  const [status, setStatus] = useState<Record<string, string>>({})

  async function save(attempt: Attempt) {
    setStatus(previous => ({ ...previous, [attempt.id]: 'Saving…' }))
    const payload = questions.map(question => ({ questionId: question.id, awardedMarks: Number(grades[attempt.id]?.[question.id]?.marks ?? 0), feedback: grades[attempt.id]?.[question.id]?.feedback ?? '' }))
    if (payload.some((item, index) => !Number.isFinite(item.awardedMarks) || item.awardedMarks < 0 || item.awardedMarks > Number(questions[index].marks))) {
      setStatus(previous => ({ ...previous, [attempt.id]: 'Check marks and try again.' }))
      return
    }
    const response = await fetch(`/api/assessments/${assessmentId}/grade`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ attemptId: attempt.id, grades: payload }) })
    const result = await response.json().catch(() => ({}))
    setStatus(previous => ({ ...previous, [attempt.id]: response.ok ? `Saved · ${result.score} marks${result.complete ? ' · grading complete' : ' · more answers need grading'}` : result.error ?? 'Could not save grades.' }))
  }

  if (!attempts.length) return <div className="module-empty"><h3>No student attempts yet</h3><p>Attempts appear after assigned students start the assessment.</p></div>
  return <div className="grading-attempts">{attempts.map(attempt => <article className="grading-attempt-card" key={attempt.id}><div className="grading-attempt-heading"><div><span className="eyebrow">{attempt.student?.student_id}</span><h2>{attempt.student?.full_name ?? 'Student'}</h2><p>{attempt.status} · {attempt.score ?? '—'} marks so far</p></div><span className={`status-pill status-${attempt.status}`}>{attempt.status}</span></div>{questions.map((question, index) => {
    const response = attempt.responses.find(item => item.question_id === question.id)
    const value = grades[attempt.id]?.[question.id] ?? { marks: '', feedback: '' }
    return <section className="grading-question" key={question.id}><div><span className="eyebrow">QUESTION {index + 1} · {question.marks} marks</span><h3>{question.question_text}</h3><Answer response={response?.response} />{question.correct_answer && <p className="grading-key"><strong>Answer key:</strong> {question.correct_answer}</p>}{question.marking_scheme && <p className="grading-key"><strong>Marking guidance:</strong> {question.marking_scheme}</p>}</div><div className="grading-controls"><label className="form-field">Marks<input type="number" min="0" max={question.marks} step="0.5" value={value.marks} onChange={event => setGrades(current => ({ ...current, [attempt.id]: { ...current[attempt.id], [question.id]: { ...value, marks: event.target.value } } }))} /></label><label className="form-field">Feedback<textarea rows={2} maxLength={2000} value={value.feedback} onChange={event => setGrades(current => ({ ...current, [attempt.id]: { ...current[attempt.id], [question.id]: { ...value, feedback: event.target.value } } }))} /></label></div></section>
  })}<div className="grading-submit-row"><span role="status">{status[attempt.id] ?? ''}</span><button className="primary-button" type="button" onClick={() => save(attempt)}><Save size={14} /> Save grades</button></div></article>)}</div>
}
