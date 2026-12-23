'use client'

import { useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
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

  return <section aria-labelledby="community-review-heading" className="paper-section rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-6">
    <div className="flex flex-col gap-3">
      <h2 id="community-review-heading" className="flex items-center gap-2 text-xl font-semibold"><ShieldCheck size={20} aria-hidden="true" /> Study Circle AI Review System</h2>
      <p id="community-review-description" className="max-w-prose text-sm text-muted-foreground">When enabled, AI screens new posts, comments, and replies before they appear. Only flagged items go to the teacher queue. When disabled, new submissions publish directly after basic privacy checks.</p>
      {readOnly ? <p className="text-sm text-muted-foreground">Only verified teacher moderators can change this setting or access the queue.</p> : error ? <div className="flex flex-wrap items-center gap-3">
        <p role="alert" className="text-sm text-destructive">{error instanceof RequestError && error.status === 401 ? 'Sign in again to manage AI review.' : 'Could not load the saved review setting.'}</p>
        <Button type="button" variant="outline" disabled={isValidating} onClick={() => { setSaveError(''); void mutate().catch(() => undefined) }}>{isValidating ? 'Retrying…' : 'Retry loading'}</Button>
      </div> : !data ? <p role="status" className="text-sm text-muted-foreground">Loading review setting…</p> : <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant={data.enabled ? 'default' : 'outline'} aria-describedby="community-review-description" disabled={saving} onClick={() => void toggle()}>{saving ? 'Saving…' : data.enabled ? 'Disable AI review' : 'Enable AI review'}</Button>
        <span role="status" className="rounded-md bg-muted px-2 py-1 text-sm font-medium text-muted-foreground">{data.enabled ? 'Enabled' : 'Disabled'}</span>
        <Link href="/community?view=queue" className="text-sm font-medium underline underline-offset-4">Open teacher review queue</Link>
      </div>}
      {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
    </div>
  </section>
}
