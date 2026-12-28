'use client'

import { useState, type FormEvent } from 'react'
import useSWR from 'swr'
import type { CreditUsage } from '@/lib/storybook-schema'
import { studioRequest } from './student/storybooks/story-controls'

const endpoint = '/api/educator/storybooks/credits'
type RosterCredits = { students: { student_id: string; credits: CreditUsage }[] }
type RosterStudent = { id: string; full_name: string; student_id: string }

function StudentCredits({ student, usage, onSave }: { student: RosterStudent; usage: CreditUsage; onSave: (credits: CreditUsage) => void }) {
  const [text, setText] = useState(String(usage.textLimit))
  const [image, setImage] = useState(String(usage.imageLimit))
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(action: 'set' | 'reset') {
    setBusy(true); setError(''); setStatus('')
    try {
      const { credits } = await studioRequest<{ credits: CreditUsage }>(endpoint, action === 'reset'
        ? { action, student: student.id }
        : { action, student: student.id, text: Number(text), image: Number(image) })
      setText(String(credits.textLimit)); setImage(String(credits.imageLimit)); onSave(credits)
      setStatus(action === 'reset' ? 'Defaults restored.' : 'Daily limits saved.')
    } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (!busy && text !== '' && image !== '') void save('set') }
  return <details className="story-panel story-page-settings">
    <summary>{student.full_name} <span className="story-muted">· {student.student_id}</span></summary>
    <form className="story-fields" onSubmit={submit}>
      <div className="story-field-grid">
        <label className="story-field">Daily text limit<input aria-label={`Daily text limit for ${student.full_name}`} type="number" min={0} max={100} step={1} required value={text} disabled={busy} onChange={event => setText(event.target.value)} /><small>{usage.textUsed} used today · {Math.max(0, usage.textLimit - usage.textUsed)} remaining</small></label>
        <label className="story-field">Daily image limit<input aria-label={`Daily image limit for ${student.full_name}`} type="number" min={0} max={100} step={1} required value={image} disabled={busy} onChange={event => setImage(event.target.value)} /><small>{usage.imageUsed} used today · {Math.max(0, usage.imageLimit - usage.imageUsed)} remaining</small></label>
      </div>
      <div className="story-actions"><button className="primary-button" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save limits'}</button><button className="secondary-button" type="button" disabled={busy || !usage.overridden} onClick={() => save('reset')}>Reset to defaults</button><span className="story-muted">{usage.overridden ? 'Custom limits' : 'Default limits'}</span></div>
      {status && <p className="story-status" role="status">{status}</p>}{error && <p className="form-error" role="alert">{error}</p>}
    </form>
  </details>
}

export function StorybookRosterCredits({ students }: { students: RosterStudent[] }) {
  const feed = useSWR<RosterCredits>(students.length ? endpoint : null, studioRequest)
  const balances = new Map(feed.data?.students.map(row => [row.student_id, row.credits]))
  return <section className="module-card storybook story-fields" aria-labelledby="storybook-credits-heading">
    <div className="section-heading"><div><h2 id="storybook-credits-heading">Storybook AI credits</h2><p>Defaults: 15 text and 10 image credits per day. Limits reset at midnight India time. Set either limit to 0 to turn off that type of generation; students can still write and reuse art.</p></div></div>
    {!students.length ? <p className="story-muted">Add a student to set their limits.</p> : feed.isLoading ? <p role="status">Loading today’s usage…</p> : feed.error ? <p className="form-error" role="alert">Storybook credits could not load. <button type="button" className="text-button" onClick={() => void feed.mutate()}>Try again</button></p> : <div className="roster-credit-grid">{students.map(student => {
      const usage = balances.get(student.id)
      return usage && <StudentCredits key={student.id} student={student} usage={usage} onSave={credits => { void feed.mutate(current => current && ({ students: current.students.map(row => row.student_id === student.id ? { ...row, credits } : row) }), { revalidate: false }) }} />
    })}</div>}
  </section>
}
