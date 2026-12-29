'use client'

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { gsap } from 'gsap'
import { Flip } from 'gsap/Flip'
import { useGSAP } from '@gsap/react'
import { ArrowRight, ChevronDown, FileCheck2, LoaderCircle, Search } from 'lucide-react'

gsap.registerPlugin(Flip, useGSAP)

export type Assessment = { id: string; title: string; status: string; starts_at: string | null; ends_at: string | null; results_released: boolean; missed?: boolean; paper: { subject: string; class_level: number; duration_minutes: number; total_marks: number } | null; attempt: { status: string; score: number | null; submitted_at?: string | null } | null }
type AssessmentState = 'in-progress' | 'ready' | 'submitted' | 'missed'

const closingTime = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })

function stateOf(assessment: Assessment): AssessmentState {
  if (assessment.missed) return 'missed'
  if (!assessment.attempt) return 'ready'
  return assessment.attempt.status === 'in_progress' ? 'in-progress' : 'submitted'
}

function codeFieldId(assessmentId: string) {
  return `assessment-code-${assessmentId}`
}

export function ReadyAssessmentLink({ assessmentId }: { assessmentId: string }) {
  const targetId = `assessment-access-${assessmentId}`
  return <a className="portal-button field-next-action" href={`#${targetId}`} onClick={event => {
    const disclosure = document.getElementById(targetId)
    if (!(disclosure instanceof HTMLDetailsElement)) return
    event.preventDefault()
    disclosure.open = true
    disclosure.scrollIntoView({ block: 'nearest' })
    disclosure.querySelector('input')?.focus({ preventScroll: true })
  }}>Enter access code <ArrowRight size={17} aria-hidden="true" /></a>
}

function AssessmentStart({ assessment }: { assessment: Assessment }) {
  const router = useRouter()
  const codeId = codeFieldId(assessment.id)
  const errorId = `${codeId}-error`
  const [accessCode, setAccessCode] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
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

  return <details className="field-assessment-access" id={`assessment-access-${assessment.id}`}>
    <summary>Enter code<span className="sr-only">: {assessment.title}</span><ChevronDown size={16} aria-hidden="true" /></summary>
    <form className="portal-code-form" method="post" onSubmit={start}>
      <label className="portal-code-label" htmlFor={codeId}>Access code<span className="sr-only"> for {assessment.title}</span></label>
      <div className="portal-code-row">
        <input id={codeId} name="access_code" className="portal-code-input" required maxLength={32} autoComplete="off" spellCheck={false} value={accessCode} onChange={event => setAccessCode(event.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined} />
        <button className="portal-button" type="submit" disabled={pending}>
          {pending && <LoaderCircle className="spin" size={15} aria-hidden="true" />}{pending ? 'Opening…' : 'Start exam'}
        </button>
      </div>
      {error && <p id={errorId} className="portal-form-error" role="alert">{error}</p>}
    </form>
  </details>
}

function StatusChips({ assessment, state }: { assessment: Assessment; state: AssessmentState }) {
  if (state === 'missed') return <span className="field-chip field-chip-missed">Missed exam</span>
  if (state === 'in-progress') return <span className="field-chip field-chip-live">In progress</span>
  if (state === 'ready') return <span className="field-chip field-chip-ready">Ready</span>
  return <>
    <span className="field-chip field-chip-submitted">Submitted</span>
    <span className={`field-chip ${assessment.results_released ? 'field-chip-released' : 'field-chip-waiting'}`}>{assessment.results_released ? 'Results released' : 'Awaiting results'}</span>
  </>
}

function AssessmentRow({ assessment, state }: { assessment: Assessment; state: AssessmentState }) {
  const { paper } = assessment
  return <li className={`field-assessment-row${state === 'missed' ? ' field-assessment-row-missed' : ''}`}>
    <span className="field-tool-icon"><FileCheck2 size={19} aria-hidden="true" /></span>
    <div className="field-assessment-info">
      <h4>{assessment.title}</h4>
      <div className="field-assessment-chips"><StatusChips assessment={assessment} state={state} /></div>
      {paper && <p>{paper.subject} · Class {paper.class_level} · {paper.duration_minutes} min · {paper.total_marks} marks</p>}
      {state === 'ready' && assessment.ends_at && <p>Closes <time dateTime={assessment.ends_at}>{closingTime.format(new Date(assessment.ends_at))}</time></p>}
      {state === 'missed' && <p>This exam closed before a submission was recorded. Your teacher can see it as a missed exam.</p>}
    </div>
    {state === 'ready' && <AssessmentStart assessment={assessment} />}
    {state === 'in-progress' && <Link className="field-queue-link" href={`/student/assessments/${assessment.id}`}>Resume <span className="sr-only">{assessment.title}</span><ArrowRight size={16} aria-hidden="true" /></Link>}
    {state === 'submitted' && (assessment.results_released ? <Link className="field-queue-link" href="/student/results">View results <span className="sr-only">for {assessment.title}</span><ArrowRight size={16} aria-hidden="true" /></Link> : <p className="field-result-waiting">Awaiting results</p>)}
    {state === 'missed' && <span className="field-result-waiting">No submission</span>}
  </li>
}

type QueueFilter = 'all' | 'awaiting' | 'released' | 'missed'
const FILTERS: { id: QueueFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'awaiting', label: 'Awaiting results' },
  { id: 'released', label: 'Results released' },
  { id: 'missed', label: 'Missed' },
]

function queueDate(assessment: Assessment) {
  const date = assessment.attempt?.submitted_at ?? assessment.ends_at ?? assessment.starts_at
  return date ? Date.parse(date) || 0 : 0
}

export function StudentAssessmentList({ assessments, initialQuery = '' }: { assessments: Assessment[]; initialQuery?: string }) {
  const [filter, setFilter] = useState<QueueFilter>('all')
  const [showAll, setShowAll] = useState(false)
  const [query, setQuery] = useState(initialQuery)
  const listRef = useRef<HTMLDivElement>(null)
  const { contextSafe } = useGSAP({ scope: listRef })
  const normalizedQuery = query.trim().toLocaleLowerCase()
  useEffect(() => setQuery(initialQuery), [initialQuery])

  const filtered = useMemo(() => assessments
    .filter(assessment => {
      const state = stateOf(assessment)
      if (filter === 'missed' && state !== 'missed') return false
      if (filter === 'awaiting' && !(state === 'submitted' && !assessment.results_released)) return false
      if (filter === 'released' && !(state === 'submitted' && assessment.results_released)) return false
      if (normalizedQuery && !`${assessment.title} ${assessment.paper?.subject ?? ''}`.toLocaleLowerCase().includes(normalizedQuery)) return false
      return true
    })
    .sort((first, second) => queueDate(second) - queueDate(first)), [assessments, filter, normalizedQuery])
  const visible = showAll ? filtered : filtered.slice(0, 3)

  function selectFilter(nextFilter: QueueFilter) {
    if (nextFilter === filter) return
    const rows = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? null : listRef.current?.querySelectorAll('.field-assessment-row')
    const state = rows?.length ? Flip.getState(rows) : null
    setFilter(nextFilter)
    setShowAll(false)
    if (state) requestAnimationFrame(contextSafe(() => Flip.from(state, { duration: .4, ease: 'power3.out', absolute: false, scale: false, stagger: .018 })))
  }

  if (!assessments.length) return (
    <div className="field-queue-empty">
      <span className="field-tool-icon"><FileCheck2 size={19} aria-hidden="true" /></span>
      <div><strong>No assessments yet</strong><p>Your assigned and submitted assessments will appear here.</p></div>
    </div>
  )
  return <div ref={listRef} className="field-queue-list">
    <div className="field-queue-toolbar">
      <div className="field-queue-filters" role="group" aria-label="Filter assessments">
        {FILTERS.map(option => <button key={option.id} type="button" className="field-queue-filter" aria-pressed={filter === option.id} onClick={() => selectFilter(option.id)}>{option.label}</button>)}
      </div>
      <label className="field-queue-search"><Search size={16} aria-hidden="true" /><span className="sr-only">Search assessments</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search assessments" /></label>
    </div>
    <p className="sr-only" role="status">{`Showing ${visible.length} of ${filtered.length} assessments${normalizedQuery ? ` matching ${query.trim()}` : ''}.`}</p>
    {visible.length ? <ul className="field-queue-items">{visible.map(assessment => <AssessmentRow key={assessment.id} assessment={assessment} state={stateOf(assessment)} />)}</ul>
      : <p className="field-queue-filter-empty">{normalizedQuery ? 'No assessments match this search.' : 'No assessments in this view.'}</p>}
    {filtered.length > 3 && <button type="button" className="field-queue-show-all" onClick={() => setShowAll(value => !value)} aria-expanded={showAll}>{showAll ? 'Show less' : `Show all ${filtered.length}`}</button>}
  </div>
}
