'use client'

import { useState } from 'react'
import useSWR, { useSWRConfig } from 'swr'
import { Check, Flag, RefreshCw, ShieldAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { communityDisplayName, feedback, reportReasons, type Listing, type Member, type Report, type ReviewItem } from '@/lib/community/types'
import { communityRequest } from './request'
import { CommunityContent } from './content'
import { CommunityAvatar } from './avatar'

export function CommunityPager({ page, hasMore, setPage }: { page: number; hasMore: boolean; setPage: (value: number) => void }) {
  if (!page && !hasMore) return null
  return <nav aria-label="Pagination" className="sc-pager">
    <button type="button" className="sc-btn sc-btn-outline sc-btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous page</button>
    <span className="sc-muted">Page {page + 1}</span>
    <button type="button" className="sc-btn sc-btn-outline sc-btn-sm" disabled={!hasMore || page >= 2500} onClick={() => setPage(page + 1)}>Next page</button>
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
  return <section aria-labelledby="teacher-review-heading" className="sc-stack">
    <div className="sc-panel-head">
      <h2 id="teacher-review-heading">Teacher review queue</h2>
      <p>Only submissions that the AI flagged as abusive, harmful, or spam appear here. Check that each item is safe and study-related before publishing.</p>
      <button type="button" className="sc-btn sc-btn-outline sc-btn-sm" disabled={recovering} onClick={() => void recover()}><RefreshCw size={15} aria-hidden="true" />{recovering ? 'Checking…' : 'Check AI review status'}</button>
    </div>
    <p role="status" className={notice ? 'sc-note' : 'sr-only'}>{notice}</p>
    {isLoading && <p role="status" className="sc-muted">Loading flagged submissions…</p>}
    {error && <p role="alert" className="sc-error">{error.message}</p>}
    {!error && data?.rows.length === 0 && <div className="sc-empty">
      <span className="sc-empty-icon"><Check size={20} aria-hidden="true" /></span>
      <h3>Nothing needs review</h3>
      <p>Submissions that pass the AI check are published automatically. Flagged items will appear here.</p>
    </div>}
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
  return <article className="sc-card">
    <header className="sc-post-head">
      <CommunityAvatar role={member.role} lookupId={item.revisionId} version={item.avatarVersion} name={item.displayName} />
      <div className="sc-post-who">
        <bdi className="sc-post-author">{communityDisplayName(item)}</bdi>
        <span className="sc-post-meta">
          <span className="sc-badge sc-badge-status-review"><Flag size={12} aria-hidden="true" /> AI flagged</span>
        </span>
      </div>
    </header>
    <h3 className="sc-activity-title">{item.title ?? (item.depth === 2 ? 'Flagged reply' : item.depth === 1 ? 'Flagged comment' : 'Flagged post')}</h3>
    {item.parentBody && <details className="sc-details"><summary>Discussion context</summary><div className="sc-details-body"><p dir="auto" className="sc-muted" style={{ whiteSpace: 'pre-wrap' }}>{item.parentBody}</p></div></details>}
    <CommunityContent item={item} role={member.role} />
    <p className="sc-note">{feedback[item.reason] ?? 'Review the submission before deciding.'}</p>
    {item.own ? <p className="sc-note">Another verified teacher must review your submission.</p> : <div className="sc-actions">
      {canApprove && <button type="button" className="sc-btn sc-btn-primary sc-btn-sm" disabled={saving} onClick={() => void choose('approve')}><Check size={15} aria-hidden="true" /> Approve and publish</button>}
      <button type="button" className="sc-btn sc-btn-outline sc-btn-sm" disabled={saving} onClick={() => void choose('decline')}>Keep rejected</button>
    </div>}
    {error && <p role="alert" className="sc-error">{error}</p>}
  </article>
}

type ReportScope = 'reports' | 'safeguarding'
type Action = 'remove' | 'dismiss' | 'escalate' | 'acknowledge'

export function CommunityModeration({ member, scope }: { member: Member; scope: ReportScope }) {
  const [page, setPage] = useState(0)
  const { data, error, isLoading, mutate } = useSWR([member.cacheKey, scope, page], () => communityRequest<Listing<Report>>(member.role, `${scope}?offset=${page * 20}`), { refreshInterval: 15000, shouldRetryOnError: false })
  const label = scope === 'reports' ? 'Reported content' : 'Safeguarding inbox'
  return <section aria-label={label} className="sc-stack">
    <div className="sc-panel-head">
      <h2>{label}</h2>
      <p>{scope === 'reports' ? 'Handle private reports about posts and replies.' : 'Follow your school’s safeguarding procedure before acknowledging an escalation.'}</p>
    </div>
    {error && <p role="alert" className="sc-error">{error.message}</p>}
    {isLoading && <p role="status" className="sc-muted">Loading private items…</p>}
    {!error && data && data.rows.length === 0 && <div className="sc-empty">
      <span className="sc-empty-icon"><ShieldAlert size={20} aria-hidden="true" /></span>
      <h3>All clear</h3>
      <p>No open {scope === 'reports' ? 'reports' : 'escalations'} on this page.</p>
    </div>}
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

  return <article className="sc-card">
    <header className="sc-post-head">
      <CommunityAvatar role={member.role} lookupId={item.revisionId} version={item.avatarVersion} name={item.displayName} />
      <div className="sc-post-who">
        <bdi className="sc-post-author">{communityDisplayName(item)}</bdi>
        <span className="sc-post-meta"><span className={cn('sc-badge', scope === 'reports' ? 'sc-badge-status-changes' : 'sc-badge-status-review')}><Flag size={12} aria-hidden="true" /> {reportReasons[item.reason]}</span></span>
      </div>
    </header>
    <h3 className="sc-activity-title">{item.title ?? 'Discussion response'}</h3>
    <CommunityContent item={item} role={member.role} />
    {item.own && <p className="sc-note">Another authorized staff member must handle this report.</p>}
    {!item.own && !done && (scope === 'reports'
      ? <div className="sc-actions">
        <button type="button" className="sc-btn sc-btn-danger sc-btn-sm" disabled={busy} onClick={() => void decide('remove')}>Remove content</button>
        <button type="button" className="sc-btn sc-btn-outline sc-btn-sm" disabled={busy} onClick={() => void decide('escalate')}>Hide and escalate</button>
        <button type="button" className="sc-btn sc-btn-ghost sc-btn-sm" disabled={busy} onClick={() => void decide('dismiss')}>Dismiss report</button>
      </div>
      : <div className="sc-actions"><button type="button" className="sc-btn sc-btn-primary sc-btn-sm" disabled={busy} onClick={() => void decide('acknowledge')}>Acknowledge escalation</button></div>)}
    {error && <p role="alert" className="sc-error">{error}</p>}
    {done && <p role="status" className="sc-note">Report updated.</p>}
  </article>
}
