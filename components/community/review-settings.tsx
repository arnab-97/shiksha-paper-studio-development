'use client'

import { useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { ShieldCheck } from 'lucide-react'
import { communityRequest, RequestError } from './request'

async function fetchReviewSetting(next?: { enabled: boolean }) {
  const signal = AbortSignal.timeout(12_000)
  try {
    const setting = await communityRequest<{ enabled: boolean }>('teacher', 'review-settings', next, signal)
    if (typeof setting?.enabled !== 'boolean') throw new Error('The server did not return a saved review setting.')
    return setting
  } catch (cause) {
    if (signal.aborted) throw new Error('The review setting request timed out.')
    throw cause
  }
}

export function CommunityReviewSettings({ memberKey }: { memberKey: string }) {
  const { data, error, isValidating, mutate } = useSWR(['educator/community/review-settings', memberKey], () => fetchReviewSetting(), { shouldRetryOnError: false })
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const readOnly = error instanceof RequestError && error.status === 403

  async function toggle() {
    if (!data || error || saving) return
    if (!data.enabled && !window.confirm('Enable AI review for Study Circle? Confirm that your school has approved AI screening of student submissions.')) return
    setSaving(true)
    setSaveError('')
    try {
      await mutate(fetchReviewSetting({ enabled: !data.enabled }), { revalidate: false })
    } catch {
      setSaveError('Could not confirm the change. Check the saved setting before trying again.')
      await mutate().catch(() => undefined)
    } finally { setSaving(false) }
  }

  return <div className="study-circle paper-section">
    <section aria-labelledby="community-review-heading" className="sc-card">
      <div className="panel-head sc-panel-head">
        <h2 id="community-review-heading" className="sc-checklist-title"><ShieldCheck size={20} aria-hidden="true" /> Study Circle AI Review System</h2>
        <p id="community-review-description" className="sc-muted" style={{ maxWidth: '62ch' }}>When enabled, AI checks new posts, comments, and replies. Content that passes is published automatically. Only content that is flagged as abusive, harmful, or spam goes to the teacher review queue. When disabled, new submissions publish directly.</p>
        {readOnly ? <p className="sc-muted">Only verified teacher moderators can change this setting or access the queue.</p> : error ? <div className="sc-actions" style={{ borderTop: 0, paddingTop: 0 }}>
          <p role="alert" className="sc-error">{error instanceof RequestError && error.status === 401 ? 'Sign in again to manage AI review.' : 'Could not load the saved review setting.'}</p>
          <button type="button" className="sc-btn sc-btn-outline sc-btn-sm" disabled={isValidating} onClick={() => { setSaveError(''); void mutate().catch(() => undefined) }}>{isValidating ? 'Retrying…' : 'Retry loading'}</button>
        </div> : !data ? <p role="status" className="sc-muted">Loading review setting…</p> : <div className="sc-actions" style={{ borderTop: 0, paddingTop: 0 }}>
          <button type="button" className={data.enabled ? 'sc-btn sc-btn-outline sc-btn-sm' : 'sc-btn sc-btn-primary sc-btn-sm'} aria-describedby="community-review-description" disabled={saving} onClick={() => void toggle()}>{saving ? 'Saving…' : data.enabled ? 'Disable AI review' : 'Enable AI review'}</button>
          <span role="status" className={data.enabled ? 'sc-badge sc-badge-status-published' : 'sc-badge sc-badge-status-removed'}>{data.enabled ? 'Enabled' : 'Disabled'}</span>
          <Link href="/community?view=queue" className="sc-btn sc-btn-ghost sc-btn-sm">Open teacher review queue</Link>
        </div>}
        {saveError && <p role="alert" className="sc-error">{saveError}</p>}
      </div>
    </section>
  </div>
}
