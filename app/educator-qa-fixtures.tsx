'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { FlaskConical, ShieldAlert } from 'lucide-react'
import { ConfirmDialog, requestJson, Toast, type ToastState } from './educator-ui'

type FixtureInfo = { available: boolean; notifications: { kind: string; label: string }[]; examScenarios: string[]; syllabus: { subject: string; title: string; chapters: { title: string; topics: string[]; learningNotes: string }[] } }
type ApplyResult = { students: number; notifications: number; syllabus: boolean }

function errorText(cause: unknown) { return cause instanceof Error ? cause.message : 'Something went wrong. Please try again.' }

export function QaFixturesPanel() {
  const { data, error, isLoading, mutate } = useSWR<FixtureInfo>('/api/educator/qa-fixtures', url => requestJson<FixtureInfo>(url), { shouldRetryOnError: false })
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<ToastState>(null)

  async function apply() {
    if (busy) return
    setBusy(true)
    try {
      const result = await requestJson<ApplyResult>('/api/educator/qa-fixtures', { body: { action: 'apply' } })
      setConfirming(false)
      setToast({ tone: 'success', text: `QA notifications added for ${result.students} ${result.students === 1 ? 'student' : 'students'} (${result.notifications} new). ${result.syllabus ? 'QA sample syllabus created.' : 'QA sample syllabus already existed.'}` })
    } catch (cause) {
      setToast({ tone: 'error', text: errorText(cause) })
    } finally { setBusy(false) }
  }

  return <div className="edu-stack">
    <section className="module-card">
      <div className="section-heading">
        <div><h2>QA fixtures</h2><p>Seed every student-facing notification state so you can test the bell, drawer, filters and auto-read behaviour without waiting for real events.</p></div>
        <button type="button" className="primary-button" onClick={() => setConfirming(true)} disabled={busy || isLoading || !data?.available}><FlaskConical size={16} aria-hidden="true" /> Apply QA fixtures</button>
      </div>
      {isLoading && <p role="status" className="assessment-subtle">Loading QA fixture details…</p>}
      {error && <div className="paper-library-error" role="alert"><strong>Could not load QA fixtures.</strong><span>{errorText(error)}</span><button type="button" className="text-button" onClick={() => void mutate()}>Try again</button></div>}
      {data && !data.available && <p className="edu-empty-inline"><ShieldAlert size={15} aria-hidden="true" /> QA fixtures are only available in development and QA environments, never in production.</p>}
      {data && <div className="edu-qa-grid">
        <div>
          <h3>Notification states</h3>
          <ul className="edu-qa-list">
            {data.notifications.map(item => <li key={item.kind}><strong>{item.label}</strong><code>{item.kind}</code></li>)}
          </ul>
          <p className="assessment-subtle">Applying adds one of each for every active student on your roster (already-seeded items are skipped), plus a sample syllabus for the first student&apos;s class.</p>
        </div>
        <div>
          <h3>Exam states to test in the runner</h3>
          <ul className="edu-qa-list">
            {data.examScenarios.map(item => <li key={item}>{item}</li>)}
          </ul>
          <p className="assessment-subtle">Open an assessment as a student (or Daily Sprint) to exercise each state. Events show up under Exam integrity.</p>
        </div>
      </div>}
    </section>
    <ConfirmDialog
      open={confirming}
      title="Apply QA fixtures?"
      description="This creates QA notifications for every active student on your roster (storybook published, daily syllabus fact, missed-exam alert) and adds a QA sample syllabus if it does not exist yet. Existing real data is not changed."
      confirmLabel="Apply fixtures"
      busy={busy}
      onConfirm={() => void apply()}
      onCancel={() => { if (!busy) setConfirming(false) }}
    />
    <Toast toast={toast} onDismiss={() => setToast(null)} />
  </div>
}
