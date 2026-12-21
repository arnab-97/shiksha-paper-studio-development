'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Button } from '@/components/ui/button'
import { feedback, reportReasons, type Listing, type Member, type Review } from '@/lib/community/types'
import { communityRequest } from './request'

const declineReasons = { privacy: 'Personal information', bullying: 'Respectful language needed', unsafe: 'Safety concern', off_topic: 'Not about schoolwork', clarity: 'Needs more detail' }

export function CommunityPager({ page, hasMore, setPage }: { page: number; hasMore: boolean; setPage: (value: number) => void }) {
  if (!page && !hasMore) return null
  return <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-2">
    <Button variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous page</Button>
    <span className="text-sm text-muted-foreground">Page {page + 1}</span>
    <Button variant="outline" disabled={!hasMore || page >= 2500} onClick={() => setPage(page + 1)}>Next page</Button>
  </nav>
}

export function CommunityModeration({ member, scope }: { member: Member; scope: 'queue' | 'reports' | 'safeguarding' }) {
  const [page, setPage] = useState(0)
  const [recovery, setRecovery] = useState('')
  const [recovering, setRecovering] = useState(false)
  const { data, error, isLoading, mutate } = useSWR([member.cacheKey, scope, page], () => communityRequest<Listing<Review>>(member.role, `${scope}?offset=${page * 20}`), { refreshInterval: 15000, shouldRetryOnError: false })

  async function recover() {
    setRecovering(true); setRecovery('')
    try {
      const result = await communityRequest<{ attempted: number; failed: number }>(member.role, 'recover', {})
      setRecovery(result.failed ? 'Some checks could not restart. Try again later.' : result.attempted ? 'Pending checks restarted.' : 'No pending checks needed to restart.')
      void mutate()
    } catch { setRecovery('Could not restart pending checks.') }
    finally { setRecovering(false) }
  }

  const label = scope === 'queue' ? 'Teacher review' : scope === 'reports' ? 'Reported content' : 'Safeguarding inbox'
  return <section aria-label={label} className="flex flex-col gap-4">
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted p-4 text-foreground">
      <h2 className="text-lg font-semibold">{label}</h2>
      <p className="text-sm text-muted-foreground">{scope === 'queue' ? 'Review for personal details, respectful language, safety, and relevance to schoolwork. Do not publish if you are unsure.' : scope === 'reports' ? 'Reports are private. Remove violations from the community or escalate serious concerns to safeguarding staff.' : 'These items are no longer visible to the community. Acknowledge only after following your school’s safeguarding procedure.'}</p>
      {scope === 'queue' && <div><Button type="button" variant="outline" disabled={recovering} onClick={() => void recover()}>{recovering ? 'Restarting…' : 'Restart stalled checks'}</Button></div>}
      {recovery && <p role="status" className="text-sm">{recovery}</p>}
    </div>
    {error && <p role="alert" className="text-destructive">{error.message}</p>}
    {isLoading && <p role="status">Loading private items…</p>}
    {data && data.rows.length === 0 && <p className="rounded-xl border border-border p-5 text-muted-foreground">Nothing to review on this page.</p>}
    {!error && data?.rows.slice(0, 20).map(item => <Decision key={item.id ?? item.revisionId} item={item} member={member} scope={scope} onDecided={() => void mutate()} />)}
    <CommunityPager page={page} hasMore={(data?.rows.length ?? 0) > 20} setPage={setPage} />
  </section>
}

function Decision({ item, member, scope, onDecided }: { item: Review; member: Member; scope: 'queue' | 'reports' | 'safeguarding'; onDecided: () => void }) {
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  async function decide(action: string) {
    setBusy(true); setError('')
    try {
      await communityRequest(member.role, 'review', { action, revisionId: item.revisionId, ...(item.id ? { reportId: item.id } : {}), ...(action === 'approve' ? { confirmed: true } : {}), ...(action === 'decline' ? { reason } : {}) })
      setDone(true); onDecided()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save this decision.'); onDecided() }
    finally { setBusy(false) }
  }

  return <article className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
    <h3 dir="auto" className="wrap-break-word font-semibold">{item.title ?? 'Discussion response'}</h3>
    {item.parentBody && <details className="text-sm"><summary>Published context</summary><p dir="auto" className="whitespace-pre-wrap wrap-break-word text-muted-foreground">{item.parentBody}</p></details>}
    <p dir="auto" className="whitespace-pre-wrap wrap-break-word">{item.body ?? 'The retained text has expired.'}</p>
    <p className="text-sm text-muted-foreground">{scope === 'queue' ? feedback[item.reason] ?? 'Check this submission before making a decision.' : reportReasons[item.reason as keyof typeof reportReasons]}</p>
    {item.own && <p className="text-sm">Another authorized staff member must handle your own submission.</p>}
    {!item.own && !done && (scope === 'queue' ? <>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /> I checked that this is schoolwork, is safe and respectful, and does not identify or give private details about anyone.</label>
      <label className="flex flex-wrap items-center gap-2 text-sm">Reason to request changes <select value={reason} onChange={event => setReason(event.target.value)} className="max-w-full rounded border border-input bg-background px-2 py-1 text-foreground"><option value="">Choose a reason</option>{Object.entries(declineReasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <div className="flex flex-wrap gap-2"><Button disabled={busy || !confirmed || !item.body} onClick={() => void decide('approve')}>Approve and publish</Button><Button variant="outline" disabled={busy || !reason} onClick={() => void decide('decline')}>Request changes</Button><Button variant="outline" disabled={busy} onClick={() => void decide('escalate')}>Escalate privately</Button></div>
    </> : scope === 'reports' ? <div className="flex flex-wrap gap-2"><Button variant="destructive" disabled={busy} onClick={() => void decide('remove')}>Remove content</Button><Button variant="outline" disabled={busy} onClick={() => void decide('escalate')}>Hide and escalate</Button><Button variant="ghost" disabled={busy} onClick={() => void decide('dismiss')}>Dismiss report</Button></div> : <div><Button disabled={busy} onClick={() => void decide('acknowledge')}>Acknowledge escalation</Button></div>)}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {done && <p role="status">Decision saved.</p>}
  </article>
}
