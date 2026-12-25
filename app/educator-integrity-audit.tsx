'use client'

import { useMemo, useState } from 'react'
import useSWR from 'swr'
import { RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react'
import { requestJson } from './educator-ui'

type EventRow = { id: string; kind: string; severity: 'info' | 'warning' | 'critical'; detail: string | null; occurred_at: string; student_id: string; assessment_id: string | null; sprint_attempt_id: string | null; studentName: string; classLevel: number | null; assessmentTitle: string | null; sprint: boolean }

const KIND_LABELS: Record<string, string> = {
  tab_hidden: 'Left exam tab',
  window_blur: 'Window lost focus',
  fullscreen_exit: 'Exited fullscreen',
  copy_blocked: 'Copy attempt blocked',
  cut_blocked: 'Cut attempt blocked',
  paste_blocked: 'Paste attempt blocked',
  context_menu_blocked: 'Right-click blocked',
  shortcut_blocked: 'Blocked keyboard shortcut',
  back_blocked: 'Back navigation blocked',
  offline: 'Connection lost during exam',
  auto_submit: 'Auto-submitted on timer expiry',
}

const timeFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
function errorText(cause: unknown) { return cause instanceof Error ? cause.message : 'Something went wrong. Please try again.' }

export function IntegrityAudit() {
  const { data, error, isLoading, mutate } = useSWR<{ events: EventRow[] }>('/api/educator/integrity', url => requestJson<{ events: EventRow[] }>(url), { shouldRetryOnError: false })
  const [scope, setScope] = useState<'all' | 'exam' | 'sprint'>('all')
  const [severity, setSeverity] = useState<'all' | 'warning' | 'critical'>('all')
  const [query, setQuery] = useState('')

  const events = useMemo(() => {
    const term = query.trim().toLowerCase()
    return (data?.events ?? []).filter(event => {
      if (scope === 'sprint' && !event.sprint) return false
      if (scope === 'exam' && event.sprint) return false
      if (severity === 'warning' && event.severity === 'info') return false
      if (severity === 'critical' && event.severity !== 'critical') return false
      if (term && !`${event.studentName} ${event.assessmentTitle ?? 'Daily Sprint'} ${KIND_LABELS[event.kind] ?? event.kind}`.toLowerCase().includes(term)) return false
      return true
    })
  }, [data, scope, severity, query])

  const counts = useMemo(() => {
    const list = data?.events ?? []
    return { total: list.length, flagged: list.filter(event => event.severity !== 'info').length, critical: list.filter(event => event.severity === 'critical').length }
  }, [data])

  return <div className="edu-stack">
    <section className="module-card">
      <div className="section-heading">
        <div><h2>Exam integrity audit</h2><p>Focus events recorded by StrictExamGuard in online assessments and Daily Sprints. Copy, paste, right-click and shortcut attempts are logged with the student and time.</p></div>
        <button type="button" className="secondary-button" onClick={() => void mutate()} disabled={isLoading}><RefreshCw size={15} aria-hidden="true" /> Refresh</button>
      </div>
      <div className="edu-integrity-summary">
        <span><ShieldCheck size={15} aria-hidden="true" /> {counts.total} total events</span>
        <span><ShieldAlert size={15} aria-hidden="true" /> {counts.flagged} warnings</span>
        <span>{counts.critical} critical</span>
      </div>
      <div className="edu-toolbar edu-toolbar-wrap">
        <div className="edu-tabs" role="group" aria-label="Filter by activity">
          {(['all', 'exam', 'sprint'] as const).map(tab => <button key={tab} type="button" aria-pressed={scope === tab} onClick={() => setScope(tab)}>{tab === 'all' ? 'All activity' : tab === 'exam' ? 'Assessments' : 'Daily Sprint'}</button>)}
        </div>
        <div className="edu-tabs" role="group" aria-label="Filter by severity">
          {(['all', 'warning', 'critical'] as const).map(tab => <button key={tab} type="button" aria-pressed={severity === tab} onClick={() => setSeverity(tab)}>{tab === 'all' ? 'Any severity' : tab === 'warning' ? 'Warnings and above' : 'Critical only'}</button>)}
        </div>
        <label className="edu-inline-field">Search<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Student, exam or event" maxLength={80} /></label>
      </div>
      {isLoading && <p role="status" className="assessment-subtle">Loading integrity events…</p>}
      {error && <div className="paper-library-error" role="alert"><strong>Could not load integrity events.</strong><span>{errorText(error)}</span><button type="button" className="text-button" onClick={() => void mutate()}>Try again</button></div>}
      {!isLoading && !error && events.length === 0 && <div className="module-empty"><span className="empty-icon"><ShieldCheck size={20} aria-hidden="true" /></span><h3>{counts.total === 0 ? 'No integrity events yet' : 'No events match these filters'}</h3><p>{counts.total === 0 ? 'When a student switches tabs, copies, pastes or leaves fullscreen during an assessment or Daily Sprint, it appears here.' : 'Try a different activity, severity or search term.'}</p></div>}
      {!isLoading && !error && events.length > 0 && <div className="paper-table-wrap"><table className="paper-table edu-integrity-table">
        <thead><tr><th>When</th><th>Student</th><th>Activity</th><th>Event</th><th>Severity</th><th>Detail</th></tr></thead>
        <tbody>{events.map(event => <tr key={event.id}>
          <td>{timeFormat.format(new Date(event.occurred_at))}</td>
          <td><strong>{event.studentName}</strong>{event.classLevel ? <small className="edu-table-sub">Class {event.classLevel}</small> : null}</td>
          <td>{event.sprint ? 'Daily Sprint' : event.assessmentTitle ?? 'Assessment'}</td>
          <td>{KIND_LABELS[event.kind] ?? event.kind}</td>
          <td><span className={`status-pill ${event.severity === 'critical' ? 'status-review' : event.severity === 'warning' ? 'status-draft' : 'status-approved'}`}>{event.severity}</span></td>
          <td>{event.detail || <span className="assessment-subtle">—</span>}</td>
        </tr>)}</tbody>
      </table></div>}
    </section>
  </div>
}
