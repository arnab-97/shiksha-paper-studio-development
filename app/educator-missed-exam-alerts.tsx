'use client'

import { useMemo, useState } from 'react'
import useSWR from 'swr'
import { BellRing, Check, RefreshCw, Send } from 'lucide-react'
import { ConfirmDialog, requestJson, Toast, type ToastState } from './educator-ui'

type MissingStudent = { id: string; fullName: string; studentId: string; classLevel: number; section: string; lastAlertAt: string | null; lastDelivery: string | null }
type MissedAssessment = { id: string; title: string; status: string; startsAt: string | null; endsAt: string | null; assignedCount: number; submittedCount: number; started: boolean; students: MissingStudent[] }
type RecentAlert = { id: string; assessmentTitle: string; studentName: string; note: string; sentAt: string; deliveryStatus: string }
type Overview = { assessments: MissedAssessment[]; recentAlerts: RecentAlert[] }
type SendResult = Overview & { sent: number; failed: number; alreadySentToday: number }
type ConfirmState = { title: string; description: string; confirmLabel: string; assessmentId: string; studentIds: string[] } | null

const timeFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
function formatTime(value: string | null) { return value ? timeFormat.format(new Date(value)) : null }
function errorText(cause: unknown) { return cause instanceof Error ? cause.message : 'Something went wrong. Please try again.' }
const STATUS_LABELS: Record<string, string> = { live: 'Live now', scheduled: 'Scheduled', closed: 'Closed' }

export function MissedExamAlerts() {
  const { data, error, isLoading, mutate } = useSWR<Overview>('/api/educator/missed-exam', url => requestJson<Overview>(url), { shouldRetryOnError: false })
  const [selected, setSelected] = useState<Record<string, string[]>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [confirm, setConfirm] = useState<ConfirmState>(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<ToastState>(null)

  const assessments = useMemo(() => {
    const list = data?.assessments ?? []
    return [...list].sort((a, b) => {
      if (a.started !== b.started) return a.started ? -1 : 1
      return b.students.length - a.students.length
    })
  }, [data])

  function toggleStudent(assessmentId: string, studentId: string) {
    setSelected(previous => {
      const current = previous[assessmentId] ?? []
      const next = current.includes(studentId) ? current.filter(id => id !== studentId) : [...current, studentId]
      return { ...previous, [assessmentId]: next }
    })
  }

  function toggleAll(assessment: MissedAssessment) {
    setSelected(previous => {
      const current = previous[assessment.id] ?? []
      const allIds = assessment.students.map(student => student.id)
      return { ...previous, [assessment.id]: current.length === allIds.length ? [] : allIds }
    })
  }

  function askSend(assessment: MissedAssessment, studentIds: string[]) {
    if (!studentIds.length) { setToast({ tone: 'error', text: 'Select at least one student first.' }); return }
    const note = (notes[assessment.id] ?? '').trim()
    setConfirm({
      title: `Send ${studentIds.length === 1 ? 'this alert' : `${studentIds.length} alerts`}?`,
      description: `${studentIds.length === 1 ? 'One student' : `${studentIds.length} students`} will get an in-app missed-exam notification for “${assessment.title}”.${note ? ` Your note will be included: “${note}”.` : ' No custom note is included.'} Each student receives at most one missed-exam notice per exam per day, and every send is logged.`,
      confirmLabel: studentIds.length === 1 ? 'Send alert' : `Send ${studentIds.length} alerts`,
      assessmentId: assessment.id,
      studentIds,
    })
  }

  async function send() {
    if (!confirm || busy) return
    setBusy(true)
    const note = (notes[confirm.assessmentId] ?? '').trim()
    try {
      const result = await requestJson<SendResult>('/api/educator/missed-exam', { body: { assessmentId: confirm.assessmentId, studentIds: confirm.studentIds, note } })
      await mutate(result, { revalidate: false })
      setSelected(previous => ({ ...previous, [confirm.assessmentId]: [] }))
      setConfirm(null)
      const parts = [`Sent ${result.sent} ${result.sent === 1 ? 'alert' : 'alerts'}.`]
      if (result.alreadySentToday) parts.push(`${result.alreadySentToday} already had a notice in the past 48 hours.`)
      if (result.failed) parts.push(`${result.failed} failed and can be retried.`)
      setToast({ tone: result.failed ? 'error' : 'success', text: parts.join(' ') })
    } catch (cause) {
      setToast({ tone: 'error', text: errorText(cause) })
    } finally { setBusy(false) }
  }

  return <div className="edu-stack">
    <section className="module-card">
      <div className="section-heading">
        <div><h2>Missed-exam alerts</h2><p>See which students have not submitted a required assessment and send one in-app alert at a time or in bulk.</p></div>
        <button type="button" className="secondary-button" onClick={() => void mutate()} disabled={isLoading}><RefreshCw size={15} aria-hidden="true" /> Refresh</button>
      </div>
      {isLoading && <p role="status" className="assessment-subtle">Loading assessments and submissions…</p>}
      {error && <div className="paper-library-error" role="alert"><strong>Could not load missed-exam data.</strong><span>{errorText(error)}</span><button type="button" className="text-button" onClick={() => void mutate()}>Try again</button></div>}
      {!isLoading && !error && assessments.length === 0 && <div className="module-empty"><span className="empty-icon"><BellRing size={20} aria-hidden="true" /></span><h3>No assessments to chase yet</h3><p>Once you assign a live, scheduled or closed assessment to students, anyone who has not submitted will appear here.</p></div>}
      {assessments.map(assessment => {
        const chosen = selected[assessment.id] ?? []
        const note = notes[assessment.id] ?? ''
        const allSelected = assessment.students.length > 0 && chosen.length === assessment.students.length
        return <article key={assessment.id} className="edu-exam-card">
          <header className="edu-exam-head">
            <div>
              <h3>{assessment.title}</h3>
              <p>
                <span className={`status-pill status-${assessment.status}`}>{STATUS_LABELS[assessment.status] ?? assessment.status}</span>
                <span>{assessment.submittedCount} of {assessment.assignedCount} assigned students submitted</span>
                {assessment.students.length > 0 && <span className="edu-missing-count">{assessment.students.length} missing</span>}
                {assessment.endsAt && <span>Closes {formatTime(assessment.endsAt)}</span>}
              </p>
            </div>
          </header>
          {!assessment.started
            ? <p className="edu-empty-inline">This assessment has not opened yet. Alerts become available once it starts.</p>
            : assessment.students.length === 0
              ? <p className="edu-empty-inline edu-complete"><Check size={15} aria-hidden="true" /> Every assigned student has submitted this assessment.</p>
              : <>
                <div className="edu-student-toolbar">
                  <label className="edu-check-all"><input type="checkbox" checked={allSelected} onChange={() => toggleAll(assessment)} /> Select all {assessment.students.length} students</label>
                  <span>{chosen.length} selected</span>
                </div>
                <ul className="edu-student-list">
                  {assessment.students.map(student => {
                    const checked = chosen.includes(student.id)
                    const alertedAt = formatTime(student.lastAlertAt)
                    return <li key={student.id} className={checked ? 'edu-student-selected' : undefined}>
                      <label className="edu-student-check">
                        <input type="checkbox" checked={checked} onChange={() => toggleStudent(assessment.id, student.id)} />
                        <span className="edu-student-copy">
                          <strong>{student.fullName}</strong>
                          <small>Class {student.classLevel} · Section {student.section} · ID {student.studentId}</small>
                        </span>
                      </label>
                      <div className="edu-student-status">
                        {alertedAt
                          ? <span className={`edu-alert-chip edu-alert-chip-${student.lastDelivery === 'failed' ? 'failed' : 'sent'}`}>{student.lastDelivery === 'failed' ? 'Last alert failed' : 'Alerted'} {alertedAt}</span>
                          : <span className="edu-alert-chip">Not alerted yet</span>}
                        <button type="button" className="secondary-button edu-small" onClick={() => askSend(assessment, [student.id])}><Send size={13} aria-hidden="true" /> Alert</button>
                      </div>
                    </li>
                  })}
                </ul>
                <div className="edu-alert-compose">
                  <label className="form-field wide">Custom note <span className="edu-optional">Optional · shown in the notification</span>
                    <textarea rows={2} maxLength={280} value={note} onChange={event => setNotes(previous => ({ ...previous, [assessment.id]: event.target.value }))} placeholder="e.g. Physics Tuition Test is still pending. Please complete it from your Study Desk." />
                  </label>
                  <button type="button" className="primary-button" disabled={!chosen.length} onClick={() => askSend(assessment, chosen)}><Send size={15} aria-hidden="true" /> Send to selected ({chosen.length})</button>
                </div>
              </>}
        </article>
      })}
    </section>
    <section className="module-card">
      <div className="section-heading"><div><h2>Recent alert log</h2><p>Each send is logged with the time and delivery status.</p></div></div>
      {!data?.recentAlerts.length
        ? <p className="edu-empty-inline">No missed-exam alerts have been sent yet.</p>
        : <div className="paper-table-wrap"><table className="paper-table"><thead><tr><th>Student</th><th>Assessment</th><th>Note</th><th>Sent</th><th>Status</th></tr></thead><tbody>
          {data.recentAlerts.map(alert => <tr key={alert.id}>
            <td><strong>{alert.studentName}</strong></td>
            <td>{alert.assessmentTitle}</td>
            <td>{alert.note || <span className="assessment-subtle">No note</span>}</td>
            <td>{formatTime(alert.sentAt)}</td>
            <td><span className={`status-pill ${alert.deliveryStatus === 'delivered' ? 'status-approved' : 'status-review'}`}>{alert.deliveryStatus}</span></td>
          </tr>)}
        </tbody></table></div>}
    </section>
    <ConfirmDialog open={Boolean(confirm)} title={confirm?.title ?? ''} description={confirm?.description ?? ''} confirmLabel={confirm?.confirmLabel ?? 'Send'} busy={busy} onConfirm={() => void send()} onCancel={() => { if (!busy) setConfirm(null) }} />
    <Toast toast={toast} onDismiss={() => setToast(null)} />
  </div>
}
