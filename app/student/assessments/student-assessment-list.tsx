'use client'

import { FormEvent, useId, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CharacterSays } from '../character-says'
import { pickLine } from '@/lib/student-motivation'
import { ArrowRight, CalendarClock, Check, Clock3, FileCheck2, KeyRound, LoaderCircle } from 'lucide-react'

export type Assessment = { id: string; title: string; status: string; starts_at: string | null; ends_at: string | null; results_released: boolean; paper: { subject: string; class_level: number; duration_minutes: number; total_marks: number } | null; attempt: { status: string; score: number | null } | null }
type AssessmentState = 'in-progress' | 'ready' | 'submitted'

const STATE_LABEL: Record<AssessmentState, string> = { 'in-progress': 'In progress', ready: 'Ready', submitted: 'Submitted' }

const GROUPS: { state: AssessmentState; title: string; description: string }[] = [
  { state: 'in-progress', title: 'In progress', description: 'Assessments you have started but not yet submitted.' },
  { state: 'ready', title: 'Ready to start', description: 'Enter the access code from your teacher to begin.' },
  { state: 'submitted', title: 'Submitted', description: 'Results appear here once your educator releases them.' },
]

const closingTime = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })

function stateOf(assessment: Assessment): AssessmentState {
  if (!assessment.attempt) return 'ready'
  return assessment.attempt.status === 'in_progress' ? 'in-progress' : 'submitted'
}

function AssessmentCard({ assessment }: { assessment: Assessment }) {
  const router = useRouter()
  const codeId = useId()
  const errorId = useId()
  const [accessCode, setAccessCode] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const state = stateOf(assessment)

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      const response = await fetch(`/api/student/assessments/${assessment.id}/start`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accessCode }) })
      if (!response.ok) {
        const result = await response.json().catch(() => null)
        setError(typeof result?.error === 'string' ? result.error : 'This assessment couldn’t be opened. Please try again.')
        return
      }
      router.push(`/student/assessments/${assessment.id}`)
    } catch {
      setError('Check your connection and try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <article className="portal-card">
      <div className="portal-card-top">
        <span className="portal-card-icon" aria-hidden="true"><FileCheck2 size={18} /></span>
        <span className={`portal-status portal-status-${state}`}>{STATE_LABEL[state]}</span>
      </div>
      <div>
        <h4 className="portal-card-title">{assessment.title}</h4>
        {assessment.paper && <p className="portal-card-subject">{assessment.paper.subject} · Class {assessment.paper.class_level}</p>}
      </div>
      {assessment.paper && (
        <ul className="portal-card-meta" aria-label="Assessment details">
          <li><Clock3 size={14} aria-hidden="true" /> {assessment.paper.duration_minutes} min</li>
          <li>{assessment.paper.total_marks} marks</li>
          {state !== 'submitted' && assessment.ends_at && (
            <li><CalendarClock size={14} aria-hidden="true" /> Closes {closingTime.format(new Date(assessment.ends_at))}</li>
          )}
        </ul>
      )}
      <div className="portal-card-footer">
        {state === 'in-progress' && (
          <Link className="portal-button portal-button-block" href={`/student/assessments/${assessment.id}`}>
            Resume assessment <span className="sr-only">: {assessment.title}</span><ArrowRight size={15} aria-hidden="true" />
          </Link>
        )}
        {state === 'submitted' && (
          <p className="portal-done">
            <Check size={16} aria-hidden="true" />
            {assessment.results_released ? <Link href="/student/results">View results</Link> : 'Your teacher hasn’t released results yet.'}
          </p>
        )}
        {state === 'ready' && <CharacterSays line={pickLine('exam')} />}
        {state === 'ready' && (
          <form className="portal-code-form" onSubmit={start}>
            <label className="portal-code-label" htmlFor={codeId}>Access code</label>
            <div className="portal-code-row">
              <input
                id={codeId}
                name="access_code"
                className="portal-code-input"
                required
                maxLength={32}
                autoComplete="off"
                spellCheck={false}
                value={accessCode}
                onChange={event => setAccessCode(event.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
              />
              <button className="portal-button" type="submit" disabled={pending}>
                {pending ? <LoaderCircle className="spin" size={15} aria-hidden="true" /> : <KeyRound size={15} aria-hidden="true" />}
                {pending ? 'Opening…' : 'Start exam'}
              </button>
            </div>
            {error && <p id={errorId} className="portal-form-error" role="alert">{error}</p>}
          </form>
        )}
      </div>
    </article>
  )
}

export function StudentAssessmentList({ assessments }: { assessments: Assessment[] }) {
  if (!assessments.length) {
    return (
      <div className="portal-empty">
        <span className="portal-card-icon" aria-hidden="true"><FileCheck2 size={18} /></span>
        <h3>You&apos;re all caught up</h3>
        <p>There are no active assessments right now. New assignments from your teachers will appear here.</p>
      </div>
    )
  }

  return (
    <div>
      {GROUPS.map(group => {
        const items = assessments.filter(assessment => stateOf(assessment) === group.state)
        if (!items.length) return null
        const headingId = `${group.state}-heading`
        return (
          <section key={group.state} id={`${group.state}-assessments`} tabIndex={group.state === 'ready' ? -1 : undefined} className="portal-section" aria-labelledby={headingId}>
            <div className="portal-section-head">
              <div>
                <h3 id={headingId}>{group.title}</h3>
                <p>{group.description}</p>
              </div>
              <span className="portal-count" aria-label={`${items.length} ${items.length === 1 ? 'assessment' : 'assessments'}`}>{items.length}</span>
            </div>
            <div className="portal-assessment-grid">
              {items.map(assessment => <AssessmentCard key={assessment.id} assessment={assessment} />)}
            </div>
          </section>
        )
      })}
    </div>
  )
}
