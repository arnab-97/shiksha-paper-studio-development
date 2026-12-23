'use client'

import { useState } from 'react'
import useSWR, { useSWRConfig } from 'swr'
import { Button } from '@/components/ui/button'
import { communityDisplayName, feedback, reportReasons, type Listing, type Member, type Report, type ReviewItem } from '@/lib/community/types'
import { communityRequest } from './request'
import { CommunityContent } from './content'

export function CommunityPager({ page, hasMore, setPage }: { page: number; hasMore: boolean; setPage: (value: number) => void }) {
  if (!page && !hasMore) return null
  return <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-2">
    <Button variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous page</Button>
    <span className="text-sm text-muted-foreground">Page {page + 1}</span>
    <Button variant="outline" disabled={!hasMore || page >= 2500} onClick={() => setPage(page + 1)}>Next page</Button>
  </nav>
}

export function TeacherReviewQueue({ member }: { member: Member }) {
  const [page, setPage] = useState(0)
  const [notice, setNotice] = useState('')
  const [recovering, setRecovering] = useState(false)
  const scope = `queue?offset=${page * 20}`
  const { data, error, isLoading, mutate } = useSWR([member.cacheKey, scope], () => communityRequest<Listing<ReviewItem>>(member.role, scope), { refreshInterval: 10000, shouldRetryOnError: false })
  const { mutate: refresh } = useSWRConfig()
  async function recover() {
    if (recovering) return
    setRecovering(true); setNotice('')
    try {
      const result = await communityRequest<{ recovered: number }>(member.role, 'recover-reviews', { queue: true })
      setNotice(result.recovered ? `${result.recovered} waiting ${result.recovered === 1 ? 'submission was' : 'submissions were'} moved here for review.` : 'No waiting submissions were found.')
      await mutate()
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : 'Could not check for waiting submissions.') }
    finally { setRecovering(false) }
  }
  async function decided(revisionId: string, action: 'approve' | 'decline') {
    await mutate(current => current && { ...current, rows: current.rows.filter(item => item.revisionId !== revisionId) }, { revalidate: false })
    setNotice(action === 'approve' ? 'Submission approved and published.' : 'Submission stays private and was returned to the author.')
    void mutate()
    void refresh(key => Array.isArray(key) && key[0] === member.cacheKey && typeof key[1] === 'string' && /^(feed|thread|replies|mine)\?/.test(key[1]))
  }
  return <section aria-labelledby="teacher-review-heading" className="flex flex-col gap-4">
    <div className="flex flex-col items-start gap-3"><h2 id="teacher-review-heading" className="text-xl font-semibold">Teacher review queue</h2><p className="text-sm text-muted-foreground">Only submissions flagged by AI appear here. Check that each item is safe and study-related before publishing.</p><Button type="button" size="sm" variant="outline" disabled={recovering} onClick={() => void recover()}>{recovering ? 'Checking…' : 'Check AI review status'}</Button></div>
    <p role="status" className={notice ? 'text-sm font-medium text-foreground' : 'sr-only'}>{notice}</p>
    {isLoading && <p role="status">Loading flagged submissions…</p>}
    {error && <p role="alert" className="text-destructive">{error.message}</p>}
    {!error && data?.rows.length === 0 && <p className="rounded-xl border border-dashed border-border p-5 text-muted-foreground">No flagged submissions on this page.</p>}
    {!error && data?.rows.slice(0, 20).map(item => <ReviewCard key={item.revisionId} item={item} member={member} decided={action => decided(item.revisionId, action)} />)}
    <CommunityPager page={page} hasMore={(data?.rows.length ?? 0) > 20} setPage={setPage} />
  </section>
}

function ReviewCard({ item, member, decided }: { item: ReviewItem; member: Member; decided: (action: 'approve' | 'decline') => Promise<void> }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const canApprove = item.reason !== 'privacy' && item.reason !== 'link'
  async function choose(action: 'approve' | 'decline') {
    setSaving(true); setError('')
    try {
      await communityRequest(member.role, 'review-action', { revisionId: item.revisionId, action })
      await decided(action)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save this review.') }
    finally { setSaving(false) }
  }
  return <article className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
    <h3 dir="auto" className="wrap-break-word font-semibold">{item.title ?? (item.depth === 2 ? 'Flagged reply' : item.depth === 1 ? 'Flagged comment' : 'Flagged post')}</h3>
    <p className="wrap-break-word text-sm text-muted-foreground">By <bdi>{communityDisplayName(item)}</bdi></p>
    {item.parentBody && <details className="text-sm text-muted-foreground"><summary className="cursor-pointer">Discussion context</summary><p dir="auto" className="whitespace-pre-wrap wrap-break-word">{item.parentBody}</p></details>}
    <CommunityContent item={item} role={member.role} />
    <p className="text-sm text-muted-foreground">{feedback[item.reason] ?? 'Review the submission before deciding.'}</p>
    {item.own ? <p className="text-sm">Another verified teacher must review your submission.</p> : <div className="flex flex-wrap gap-2">
      {canApprove && <Button disabled={saving} onClick={() => void choose('approve')}>Approve and publish</Button>}
      <Button variant="outline" disabled={saving} onClick={() => void choose('decline')}>Keep rejected</Button>
    </div>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </article>
}

type ReportScope = 'reports' | 'safeguarding'
type Action = 'remove' | 'dismiss' | 'escalate' | 'acknowledge'

export function CommunityModeration({ member, scope }: { member: Member; scope: ReportScope }) {
  const [page, setPage] = useState(0)
  const { data, error, isLoading, mutate } = useSWR([member.cacheKey, scope, page], () => communityRequest<Listing<Report>>(member.role, `${scope}?offset=${page * 20}`), { refreshInterval: 15000, shouldRetryOnError: false })
  const label = scope === 'reports' ? 'Reported content' : 'Safeguarding inbox'
  return <section aria-label={label} className="flex flex-col gap-4">
    <div>
      <h2 className="text-xl font-semibold">{label}</h2>
      <p className="text-sm text-muted-foreground">{scope === 'reports' ? 'Handle private reports about posts and replies.' : 'Follow your school’s safeguarding procedure before acknowledging an escalation.'}</p>
    </div>
    {error && <p role="alert" className="text-destructive">{error.message}</p>}
    {isLoading && <p role="status">Loading private items…</p>}
    {!error && data && data.rows.length === 0 && <p className="rounded-xl border border-border p-5 text-muted-foreground">No open {scope === 'reports' ? 'reports' : 'escalations'} on this page.</p>}
    {!error && data?.rows.slice(0, 20).map(item => <ReportedItem key={item.id} item={item} member={member} scope={scope} onDecided={() => void mutate()} />)}
    <CommunityPager page={page} hasMore={(data?.rows.length ?? 0) > 20} setPage={setPage} />
  </section>
}

function ReportedItem({ item, member, scope, onDecided }: { item: Report; member: Member; scope: ReportScope; onDecided: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  async function decide(action: Action) {
    setBusy(true); setError('')
    try {
      await communityRequest(member.role, 'report-action', { action, revisionId: item.revisionId, reportId: item.id })
      setDone(true); onDecided()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update this report.') }
    finally { setBusy(false) }
  }

  return <article className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
    <h3 dir="auto" className="wrap-break-word font-semibold">{item.title ?? 'Discussion response'}</h3>
    <p className="wrap-break-word text-sm text-muted-foreground">Reported content by <bdi>{communityDisplayName(item)}</bdi></p>
    <CommunityContent item={item} role={member.role} />
    <p className="text-sm text-muted-foreground">{reportReasons[item.reason]}</p>
    {item.own && <p className="text-sm">Another authorized staff member must handle this report.</p>}
    {!item.own && !done && (scope === 'reports' ? <div className="flex flex-wrap gap-2"><Button variant="destructive" disabled={busy} onClick={() => void decide('remove')}>Remove content</Button><Button variant="outline" disabled={busy} onClick={() => void decide('escalate')}>Hide and escalate</Button><Button variant="ghost" disabled={busy} onClick={() => void decide('dismiss')}>Dismiss report</Button></div> : <div><Button disabled={busy} onClick={() => void decide('acknowledge')}>Acknowledge escalation</Button></div>)}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {done && <p role="status">Report updated.</p>}
  </article>
}
