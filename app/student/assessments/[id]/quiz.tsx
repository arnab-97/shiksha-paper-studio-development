'use client'

import { FormEvent, useEffect, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Check, Clock3, FileText, LoaderCircle, Send } from 'lucide-react'
import { AssessmentMessages } from '../assessment-messages'
import { ExamPaperPanel, type SavedSheet } from './exam-paper-panel'
import { QuestionText } from '@/components/question-text'
import { StrictExamGuard } from '@/components/strict-exam-guard'

type Question = { id: string; question_text: string; question_type: string; options: unknown; marks: number; section_heading: string | null }
type UploadedFile = { path: string; fileName: string; mimeType: string }
type AnswerObject = { text: string; answerFiles: UploadedFile[] }
type Props = { assessmentId: string; focusBuddy?: ReactNode; hasPdf: boolean; initialSheets: SavedSheet[]; title: string; durationMinutes: number; startedAt: string; pausedSeconds: number; initialFocusEvents: number; questions: Question[]; initialResponses: Array<{ question_id: string; response: unknown }>; initialMessages: Array<{ id: string; sender_role: 'student' | 'teacher'; body: string; created_at: string }> }

function answerText(value: unknown) {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object' && 'text' in value && typeof value.text === 'string') return value.text
  return ''
}

function answerFiles(value: unknown): UploadedFile[] {
  if (!value || typeof value !== 'object' || !('answerFiles' in value) || !Array.isArray(value.answerFiles)) return []
  return value.answerFiles.filter((file): file is UploadedFile => !!file && typeof file === 'object' && typeof file.path === 'string' && typeof file.fileName === 'string' && typeof file.mimeType === 'string')
}

function optionValues(value: unknown) {
  if (!Array.isArray(value)) return []
  return value.map((option, index) => {
    if (typeof option === 'string') return { value: option, label: option }
    if (option && typeof option === 'object') {
      const item = option as Record<string, unknown>
      const answer = String(item.value ?? item.id ?? item.label ?? item.text ?? index + 1)
      const label = String(item.label ?? String.fromCharCode(65 + index))
      const text = String(item.text ?? item.value ?? '')
      return { value: String(item.value ?? item.id ?? label), label: text ? `${label}. ${text}` : label }
    }
    return { value: String(index + 1), label: String(option) }
  })
}

function isAnswered(value: unknown) {
  if (typeof value === 'string') return value.trim().length > 0
  if (!value || typeof value !== 'object') return false
  return answerText(value).trim().length > 0 || answerFiles(value).length > 0
}

function formatTime(totalSeconds: number) {
  const safe = Math.max(0, totalSeconds)
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
}

export function StudentQuizEnded({ assessmentId }: { assessmentId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function finalize() {
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/student/assessments/${assessmentId}/submit`, { method: 'POST' })
      if (!response.ok) {
        const result = await response.json().catch(() => null)
        throw new Error(result?.error ?? 'Saved answers could not be submitted.')
      }
      router.replace('/student/assessments?submitted=1')
      router.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Saved answers could not be submitted.')
      setBusy(false)
    }
  }
  return <main className="student-quiz-page field-exam">
    <header className="quiz-header field-exam-bar"><a className="field-exam-back" href="/student/assessments"><ArrowLeft size={17} aria-hidden="true" /> Study Desk</a></header>
    <section className="quiz-content" aria-labelledby="exam-ended-heading">
      <div className="quiz-question flex flex-col items-start gap-3">
        <h1 id="exam-ended-heading" className="text-xl font-semibold">This assessment has ended</h1>
        <p>The questions are no longer available. You can still submit the answers that were saved before the deadline.</p>
        <button className="primary-button" type="button" disabled={busy} onClick={() => void finalize()}>{busy ? 'Submitting…' : 'Submit saved answers'}</button>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    </section>
  </main>
}

export function StudentQuiz({ assessmentId, title, durationMinutes, startedAt, pausedSeconds: initialPausedSeconds, initialFocusEvents, questions, initialResponses, initialMessages, hasPdf, initialSheets, focusBuddy }: Props) {
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const resumeRef = useRef<HTMLButtonElement>(null)
  const lastFocused = useRef<HTMLElement | null>(null)
  const offlineAt = useRef<number | null>(typeof navigator !== 'undefined' && !navigator.onLine ? Date.now() : null)
  const recoveryPending = useRef(false)
  const saveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  const submittingRef = useRef(false)
  const autoSubmittedRef = useRef(false)
  function reportIntegrity(kind: string, detail?: string) {
    void fetch(`/api/student/assessments/${assessmentId}/integrity`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, detail }), keepalive: true }).catch(() => undefined)
  }
  const latest = useRef<Record<string, unknown>>(Object.fromEntries(initialResponses.map(item => [item.question_id, item.response])))
  const [answers, setAnswers] = useState<Record<string, unknown>>(latest.current)
  const [pausedSeconds, setPausedSeconds] = useState(initialPausedSeconds)
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' && !navigator.onLine)
  const [focusEvents, setFocusEvents] = useState(initialFocusEvents)
  const [focusWarning, setFocusWarning] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(() => Math.max(0, Math.floor((new Date(startedAt).getTime() + (durationMinutes * 60 + initialPausedSeconds) * 1000 - Date.now()) / 1000)))
  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [uploading, setUploading] = useState<Record<string, boolean>>({})
  const [sheetUploading, setSheetUploading] = useState(false)
  const [sheets, setSheets] = useState(initialSheets)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function saveAll(snapshot = latest.current) {
    setSaving(true)
    try {
      const response = await fetch(`/api/student/assessments/${assessmentId}/responses`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ responses: Object.entries(snapshot).map(([questionId, answer]) => ({ questionId, response: answer })) }) })
      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        setError(result.error ?? 'Answers could not be saved. Please retry.')
        return false
      }
      setError('')
      setMessage('All changes saved')
      return true
    } catch {
      setError('Network unavailable. Your answers will retry when you are back online.')
      return false
    } finally {
      setSaving(false)
    }
  }

  function changeAnswer(questionId: string, value: unknown) {
    const current = latest.current[questionId]
    const files = answerFiles(current)
    const answer = typeof value === 'string' && files.length ? { text: value, answerFiles: files } : value
    const next = { ...latest.current, [questionId]: answer }
    latest.current = next
    setAnswers(next)
    setMessage('Saving…')
    if (saveTimers.current[questionId]) clearTimeout(saveTimers.current[questionId])
    saveTimers.current[questionId] = setTimeout(() => { void saveAll(next) }, 650)
  }

  async function uploadAnswerFiles(questionId: string, files: FileList | null) {
    if (!files?.length) return
    setUploading(current => ({ ...current, [questionId]: true }))
    setError('')
    let uploadedCount = 0
    try {
      for (const file of Array.from(files)) {
        if (file.size > 20 * 1024 * 1024) throw new Error(`${file.name} is over the 20 MB upload limit.`)
        const body = new FormData()
        body.set('questionId', questionId)
        body.set('file', file)
        const response = await fetch(`/api/student/assessments/${assessmentId}/uploads`, { method: 'POST', body })
        const result = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(result.error || 'The answer file could not be uploaded.')
        const current = latest.current[questionId]
        const nextAnswer: AnswerObject = { text: answerText(current), answerFiles: result.answerFiles }
        const next = { ...latest.current, [questionId]: nextAnswer }
        latest.current = next
        setAnswers(next)
        uploadedCount += 1
      }
      setMessage(`${uploadedCount} answer file${uploadedCount === 1 ? '' : 's'} uploaded and saved`)
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'The answer file could not be uploaded.')
    } finally {
      setUploading(current => ({ ...current, [questionId]: false }))
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submittingRef.current) return
    if (!navigator.onLine) { setError('Your exam is paused while offline. Reconnect before submitting so your latest answers can sync.'); return }
    if (sheetUploading || Object.values(uploading).some(Boolean)) { setError('Wait for answer uploads to finish before submitting.'); return }
    submittingRef.current = true
    setSubmitting(true)
    setError('')
    Object.values(saveTimers.current).forEach(timer => clearTimeout(timer))
    const saved = await saveAll()
    const deadline = new Date(startedAt).getTime() + durationMinutes * 60_000 + pausedSeconds * 1000
    if (!saved && Date.now() < deadline) { submittingRef.current = false; setSubmitting(false); return }
    let response: Response
    try {
      response = await fetch(`/api/student/assessments/${assessmentId}/submit`, { method: 'POST' })
    } catch {
      submittingRef.current = false
      setSubmitting(false)
      setError('Check your connection and submit again. Your saved answers are safe.')
      return
    }
    const result = await response.json().catch(() => ({}))
    setSubmitting(false)
    if (!response.ok) { submittingRef.current = false; setError(result.error ?? 'Your assessment could not be submitted.'); return }
    router.replace('/student/assessments?submitted=1')
    router.refresh()
  }

  const monitorFocus = secondsLeft > 0 && !submitting
  useEffect(() => {
    if (!monitorFocus) return
    const recordFocusChange = () => {
      if (document.visibilityState !== 'hidden') {
        resumeRef.current?.focus()
        return
      }
      if (!resumeRef.current && document.activeElement instanceof HTMLElement) lastFocused.current = document.activeElement
      setFocusWarning(true)
      void fetch(`/api/student/assessments/${assessmentId}/focus`, { method: 'POST', keepalive: true })
        .then(async response => {
          if (!response.ok) return
          const { count } = await response.json()
          if (Number.isInteger(count)) setFocusEvents(previous => Math.max(previous, count))
        }).catch(() => undefined)
    }
    document.addEventListener('visibilitychange', recordFocusChange)
    return () => document.removeEventListener('visibilitychange', recordFocusChange)
  }, [assessmentId, monitorFocus])

  useEffect(() => {
    if (focusWarning) {
      if (document.visibilityState === 'visible') resumeRef.current?.focus()
    } else {
      lastFocused.current?.focus()
      lastFocused.current = null
    }
  }, [focusWarning])

  useEffect(() => {
    const markOffline = () => {
      offlineAt.current ??= Date.now()
      setOffline(true)
      setMessage('Connection lost — exam timer paused')
    }
    const markOnline = () => setMessage('Connection restored — resuming exam timer')
    window.addEventListener('offline', markOffline)
    window.addEventListener('online', markOnline)
    const timer = setInterval(async () => {
      if (!navigator.onLine) markOffline()
      if (navigator.onLine && offlineAt.current !== null && !recoveryPending.current) {
        recoveryPending.current = true
        const offlineSeconds = Math.min(15 * 60, Math.max(0, Math.floor((Date.now() - offlineAt.current) / 1000)))
        try {
          const response = await fetch(`/api/student/assessments/${assessmentId}/pause`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ offlineSeconds }) })
          if (response.ok) {
            const result = await response.json()
            setPausedSeconds(Number(result.pausedSeconds) || 0)
            offlineAt.current = null
            setOffline(false)
            setMessage('Connection restored — answers will sync automatically')
            void saveAll()
          } else setError('Connection restored, but exam recovery could not be confirmed. Retrying…')
        } catch {
          setError('Connection restored, but exam recovery could not be confirmed. Retrying…')
        } finally {
          recoveryPending.current = false
        }
      }
      const now = offlineAt.current ?? Date.now()
      const deadline = new Date(startedAt).getTime() + durationMinutes * 60_000 + pausedSeconds * 1000
      const remaining = Math.floor((deadline - now) / 1000)
      setSecondsLeft(Math.max(0, remaining))
      if (remaining <= 0 && !offlineAt.current && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true
        reportIntegrity('auto_submit')
        formRef.current?.requestSubmit()
      }
    }, 1000)
    return () => {
      clearInterval(timer)
      window.removeEventListener('offline', markOffline)
      window.removeEventListener('online', markOnline)
    }
  }, [assessmentId, durationMinutes, pausedSeconds, startedAt])

  const answeredCount = questions.filter(question => isAnswered(answers[question.id])).length
  const progressPercent = questions.length ? Math.round((answeredCount / questions.length) * 100) : 0

  return <main className="student-quiz-page field-exam">
    <header className="quiz-header field-exam-bar">
      <a className="field-exam-back" href="/student/assessments"><ArrowLeft size={17} aria-hidden="true" /> Study Desk</a>
      <div className="field-exam-timer-group">
        {!focusWarning && focusBuddy}
        <div className={`quiz-timer ${secondsLeft < 300 ? 'quiz-timer-warning' : ''}`} role="timer" aria-label={offline ? 'Time remaining, paused' : 'Time remaining'}>
          <Clock3 size={17} aria-hidden="true" /><span suppressHydrationWarning>{formatTime(secondsLeft)}</span>{offline && <small>Paused</small>}
        </div>
      </div>
    </header>
    <StrictExamGuard active={monitorFocus} mode="exam" onEvent={event => reportIntegrity(event.kind, event.detail)} />
    {focusWarning && <section className="quiz-content" aria-labelledby="resume-exam-heading">
      <div className="quiz-question flex flex-col items-start gap-3">
        <h2 id="resume-exam-heading">Resume your assessment</h2>
        <p role="status">The exam tab was hidden. Your answers are still here and the timer keeps running unless you&apos;re offline.</p>
        <button ref={resumeRef} className="primary-button" type="button" onClick={() => setFocusWarning(false)}>Resume assessment</button>
      </div>
    </section>}
    <div hidden={focusWarning}>
    <div className="quiz-content">
      <div className="quiz-title-row">
        <div><p className="field-exam-tag">Online assessment</p><h1>{title}</h1><p>{questions.length} {questions.length === 1 ? 'question' : 'questions'} · {durationMinutes} minutes{focusEvents > 0 ? ` · ${focusEvents} browser tab switch${focusEvents === 1 ? '' : 'es'} recorded` : ''}</p></div>
      </div>
      <div className="field-exam-status">
        <div className="quiz-progress"><div className="quiz-progress-track" role="progressbar" aria-label="Questions answered" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={answeredCount}><span style={{ width: `${progressPercent}%` }} /></div><p>{answeredCount} of {questions.length} answered</p></div>
        <span className="quiz-save-state" role="status">{saving && <LoaderCircle className="spin" size={14} aria-hidden="true" />}{saving ? 'Saving answers' : error ? 'Check the notice below' : message || 'Autosave enabled'}</span>
      </div>
      <p className="text-sm text-[color:var(--sp-muted)]">Stay on this exam tab. Leaving it may be recorded for your teacher. Copying and pasting are disabled in the exam form, and the exam cannot be printed from here. You can still type or attach your own work.</p>
      {offline && <p className="form-error quiz-error" role="alert">Your exam timer is paused while you&apos;re offline. Reconnect to sync answers and resume.</p>}
      <nav className="field-exam-tools print:hidden" aria-label="Assessment tools">
        <a className="secondary-button quiz-print-button" href="#exam-paper"><FileText size={16} aria-hidden="true" /> Paper &amp; answer sheet</a>
      </nav>
      <form ref={formRef} onSubmit={submit} className="quiz-form" aria-labelledby="online-questions"
        onCopy={event => event.preventDefault()} onCut={event => event.preventDefault()} onPaste={event => event.preventDefault()}
        onDragStart={event => { if (!(event.target instanceof HTMLInputElement && event.target.type === 'file')) event.preventDefault() }}
        onDrop={event => { if (!(event.target instanceof HTMLInputElement && event.target.type === 'file' && event.dataTransfer.types.includes('Files'))) event.preventDefault() }}
      >
        <h2 className="field-online-questions" id="online-questions">Online questions</h2>
        {questions.map((question, index) => {
      const options = optionValues(question.options)
      const answer = answers[question.id]
      return <section className="quiz-question" key={question.id}>{question.section_heading && question.section_heading !== questions[index - 1]?.section_heading && <p className="font-semibold text-foreground">{question.section_heading}</p>}<div className="quiz-question-heading"><span>QUESTION {index + 1}</span><span>{question.marks} {Number(question.marks) === 1 ? 'mark' : 'marks'}</span></div><h2><QuestionText text={question.question_text} /></h2>{options.length ? <fieldset className="quiz-options"><legend className="sr-only">Choose an answer for question {index + 1}</legend>{options.map(option => <label key={`${question.id}-${option.value}`}><input type="radio" name={`question-${question.id}`} checked={answer === option.value} onChange={() => changeAnswer(question.id, option.value)} /><QuestionText text={option.label} /></label>)}</fieldset> : <div className="quiz-written-answer"><label className="quiz-answer-field"><span className="sr-only">Your typed answer to question {index + 1}</span><textarea rows={4} maxLength={10000} value={answerText(answer)} onChange={event => changeAnswer(question.id, event.target.value)} placeholder="Write your answer here, or upload a photo of your handwritten work…" /></label><div className="quiz-print-answer-lines" aria-hidden="true">{Array.from({ length: Math.min(8, Math.max(2, Math.ceil(Number(question.marks) * 1.5))) }, (_, lineIndex) => <span key={lineIndex} />)}</div><label className="answer-upload-control"><span>{uploading[question.id] ? 'Uploading answer…' : answerFiles(answer).length >= 8 ? 'Upload limit reached' : 'Capture or upload answer pages'}</span><small>Take several photos or select files · JPG, PNG or PDF · 20 MB total per question</small><input type="file" accept="application/pdf,image/jpeg,image/png" capture="environment" multiple disabled={uploading[question.id] || submitting || answerFiles(answer).length >= 8} onChange={event => { void uploadAnswerFiles(question.id, event.target.files); event.currentTarget.value = '' }} /></label>{answerFiles(answer).length > 0 && <ul className="uploaded-answer-files">{answerFiles(answer).map(file => <li key={file.path}><Check size={13} />{file.fileName}</li>)}</ul>}</div>}</section>
        })}
        <ExamPaperPanel assessmentId={assessmentId} hasPdf={hasPdf} files={sheets} setFiles={setSheets} busy={sheetUploading} setBusy={setSheetUploading} disabled={offline || submitting || secondsLeft <= 0} />
        {error && <p className="form-error quiz-error" role="alert">{error}</p>}
        <section className="quiz-submit-row" aria-labelledby="exam-submit-heading">
          <div><h2 id="exam-submit-heading">Finish assessment</h2><p>{sheets.length > 0 ? `${sheets.length} answer-sheet ${sheets.length === 1 ? 'file is' : 'files are'} attached. ` : ''}You cannot change your answers after submission.</p></div>
          <button className="primary-button" type="submit" disabled={submitting || sheetUploading}>{submitting ? 'Submitting…' : 'Submit assessment'} <Send size={15} aria-hidden="true" /></button>
        </section>
      </form>
      <div className="field-exam-messages print:hidden"><AssessmentMessages assessmentId={assessmentId} role="student" initialMessages={initialMessages} /></div>
    </div>
    </div>
  </main>
}
