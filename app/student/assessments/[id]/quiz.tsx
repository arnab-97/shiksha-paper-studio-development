'use client'

import { FormEvent, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Clock3, LoaderCircle, Send } from 'lucide-react'

type Question = { id: string; question_text: string; question_type: string; options: unknown; marks: number }
type Props = { assessmentId: string; title: string; durationMinutes: number; startedAt: string; questions: Question[]; initialResponses: Array<{ question_id: string; response: unknown }> }

function optionValues(value: unknown) {
  if (!Array.isArray(value)) return []
  return value.map((option, index) => {
    if (typeof option === 'string') return { value: option, label: option }
    if (option && typeof option === 'object') {
      const item = option as Record<string, unknown>
      const answer = String(item.value ?? item.id ?? item.label ?? item.text ?? index + 1)
      return { value: answer, label: String(item.label ?? item.text ?? item.value ?? answer) }
    }
    return { value: String(index + 1), label: String(option) }
  })
}

function formatTime(totalSeconds: number) {
  const safe = Math.max(0, totalSeconds)
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
}

export function StudentQuiz({ assessmentId, title, durationMinutes, startedAt, questions, initialResponses }: Props) {
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const saveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  const latest = useRef<Record<string, unknown>>(Object.fromEntries(initialResponses.map(item => [item.question_id, item.response])))
  const [answers, setAnswers] = useState<Record<string, unknown>>(latest.current)
  const [secondsLeft, setSecondsLeft] = useState(() => Math.max(0, Math.floor((new Date(startedAt).getTime() + durationMinutes * 60_000 - Date.now()) / 1000)))
  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function saveAll(snapshot = latest.current) {
    setSaving(true)
    const response = await fetch(`/api/student/assessments/${assessmentId}/responses`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ responses: Object.entries(snapshot).map(([questionId, answer]) => ({ questionId, response: answer })) }) })
    setSaving(false)
    if (!response.ok) {
      const result = await response.json().catch(() => ({}))
      setError(result.error ?? 'Answers could not be saved. Please retry.')
      return false
    }
    setError('')
    setMessage('All changes saved')
    return true
  }

  function changeAnswer(questionId: string, value: unknown) {
    const next = { ...latest.current, [questionId]: value }
    latest.current = next
    setAnswers(next)
    setMessage('Saving…')
    if (saveTimers.current[questionId]) clearTimeout(saveTimers.current[questionId])
    saveTimers.current[questionId] = setTimeout(() => { void saveAll(next) }, 650)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError('')
    Object.values(saveTimers.current).forEach(timer => clearTimeout(timer))
    const saved = await saveAll()
    const deadline = new Date(startedAt).getTime() + durationMinutes * 60_000
    if (!saved && Date.now() < deadline) { setSubmitting(false); return }
    const response = await fetch(`/api/student/assessments/${assessmentId}/submit`, { method: 'POST' })
    const result = await response.json().catch(() => ({}))
    setSubmitting(false)
    if (!response.ok) { setError(result.error ?? 'Your assessment could not be submitted.'); return }
    router.replace('/student/assessments?submitted=1')
    router.refresh()
  }

  useEffect(() => {
    const timer = setInterval(() => {
      const remaining = Math.floor((new Date(startedAt).getTime() + durationMinutes * 60_000 - Date.now()) / 1000)
      setSecondsLeft(Math.max(0, remaining))
      if (remaining <= 0) {
        clearInterval(timer)
        formRef.current?.requestSubmit()
      }
    }, 1000)
    return () => clearInterval(timer)
  }, [durationMinutes, startedAt])

  return <main className="student-quiz-page"><header className="quiz-header"><a className="brand-lockup" href="/student/assessments"><span className="brand-symbol"><Check size={17} /></span><span>shiksha<span className="brand-muted">.studio</span></span></a><div className={`quiz-timer ${secondsLeft < 300 ? 'quiz-timer-warning' : ''}`} aria-live="polite"><Clock3 size={16} /><span>{formatTime(secondsLeft)}</span></div></header><div className="quiz-content"><div className="quiz-title-row"><div><span className="eyebrow">ONLINE ASSESSMENT</span><h1>{title}</h1><p>{questions.length} questions · {durationMinutes} minutes</p></div><span className="quiz-save-state" role="status">{saving ? <LoaderCircle className="spin" size={14} /> : <Check size={14} />}{saving ? 'Saving answers' : message || 'Autosave enabled'}</span></div>
    <form ref={formRef} onSubmit={submit} className="quiz-form">{questions.map((question, index) => {
      const options = optionValues(question.options)
      const answer = answers[question.id]
      return <section className="quiz-question" key={question.id}><div className="quiz-question-heading"><span>QUESTION {index + 1}</span><span>{question.marks} {Number(question.marks) === 1 ? 'mark' : 'marks'}</span></div><h2>{question.question_text}</h2>{options.length ? <fieldset className="quiz-options"><legend className="sr-only">Choose an answer for question {index + 1}</legend>{options.map(option => <label key={`${question.id}-${option.value}`}><input type="radio" name={`question-${question.id}`} checked={answer === option.value} onChange={() => changeAnswer(question.id, option.value)} /><span>{option.label}</span></label>)}</fieldset> : <label className="quiz-answer-field"><span className="sr-only">Your answer to question {index + 1}</span><textarea rows={4} maxLength={10000} value={typeof answer === 'string' ? answer : ''} onChange={event => changeAnswer(question.id, event.target.value)} placeholder="Write your answer here…" /> </label>}</section>
    })}{error && <p className="form-error quiz-error" role="alert">{error}</p>}<div className="quiz-submit-row"><p>Review your answers before submitting. You cannot change them after submission.</p><button className="primary-button" type="submit" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit assessment'} <Send size={15} /></button></div></form></div></main>
}
