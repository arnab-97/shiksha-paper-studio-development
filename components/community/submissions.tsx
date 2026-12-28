'use client'

import { useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { communityDisplayName, feedback, type Listing, type Member, type OnSubmitted, type Submission } from '@/lib/community/types'
import { DeleteCommunityPost } from './delete-post'
import { Composer } from './composer'
import { CommunityContent } from './content'
import { CommunityPager } from './moderation'
import { ReviewChecklist } from './review-checklist'
import { communityPath, communityRequest } from './request'

const statuses: Record<Submission['status'], string> = {
  checking: 'Checking with AI',
  review: 'Awaiting teacher review',
  changes: 'Needs changes',
  published: 'Published',
  removed: 'Removed',
}

export function Submissions({ member, retryAt, onSubmitted }: { member: Member; retryAt: string | null; onSubmitted: OnSubmitted }) {
  const [page, setPage] = useState(0)
  const [editId, setEditId] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState('')
  const scope = `mine?offset=${20 * page}`
  const { data, error, isLoading, mutate } = useSWR([member.cacheKey, scope], () => communityRequest<Listing<Submission>>(member.role, scope), {
    refreshInterval: latest => latest?.rows.some(item => item.status === 'checking') ? 3500 : 15000,
    shouldRetryOnError: false,
  })
  const limit = [retryAt, data?.retryAt].filter((value): value is string => !!value).sort().at(-1) ?? null
  async function refreshStatus() {
    if (refreshing) return
    setRefreshing(true); setRefreshError('')
    try { await communityRequest(member.role, 'recover-reviews', { queue: false }); await mutate() }
    catch (cause) { setRefreshError(cause instanceof Error ? cause.message : 'Could not refresh the review status.') }
    finally { setRefreshing(false) }
  }
  return <section aria-labelledby="private-submissions" className="sc-stack">
    <div className="sc-section-head">
      <div className="sc-section-title">
        <h2 id="private-submissions">My activity</h2>
        <p>Your posts, comments, and replies in Study Circle. Private items are only visible to you and your teachers.</p>
      </div>
      <button type="button" className="sc-btn sc-btn-outline sc-btn-sm" disabled={refreshing} onClick={() => void refreshStatus()}><RefreshCw size={15} aria-hidden="true" />{refreshing ? 'Refreshing…' : 'Refresh status'}</button>
    </div>
    {refreshError && <p role="alert" className="sc-error">{refreshError}</p>}
    {isLoading && <div className="sc-stack" aria-hidden="true">
      {[0, 1].map(item => <div key={item} className="sc-card"><div className="sc-skel-lines"><span className="sc-skeleton" style={{ height: 16, width: '40%' }} /><span className="sc-skeleton" style={{ height: 12, width: '100%' }} /><span className="sc-skeleton" style={{ height: 12, width: '78%' }} /></div></div>)}
    </div>}
    {isLoading && <p role="status" className="sr-only">Loading your activity…</p>}
    {error && <p role="alert" className="sc-error">{error.message}</p>}
    {data && !data.rows.length && <div className="sc-empty">
      <h3>Nothing here yet</h3>
      <p>Your published posts and replies will appear here, along with anything waiting for a check.</p>
    </div>}
    {!error && data?.rows.slice(0, 20).map(item => <article key={item.id} className="sc-card">
      <div className="sc-activity-top">
        <h3 dir="auto" className="sc-activity-title">{item.title ?? (item.depth === 2 ? 'Reply' : item.depth === 1 ? 'Comment' : 'Post')}</h3>
        <span className={cn('sc-badge', `sc-badge-status-${item.status}`)}>{statuses[item.status]}</span>
      </div>
      <p className="sc-muted">By <bdi>{communityDisplayName(item)}</bdi></p>
      {item.status === 'checking' && <ReviewChecklist state={{ status: item.status, reason: item.reason }} compact onRefresh={() => void refreshStatus()} refreshing={refreshing} />}
      {item.body && item.status !== 'checking' && <CommunityContent item={item} role={member.role} />}
      {item.reason && item.status !== 'checking' && <p className="sc-note">{feedback[item.reason] ?? 'Check the details of this submission.'}</p>}
      {item.threadId && <Link href={`${communityPath(member.role)}?thread=${item.threadId}`} className="sc-back" style={{ alignSelf: 'flex-start' }}>Open published discussion</Link>}
      {item.editable && editId !== item.id && <div className="sc-actions" style={{ borderTop: 0, paddingTop: 0 }}>
        <button type="button" className="sc-btn sc-btn-outline sc-btn-sm" onClick={() => setEditId(item.id)}>Edit and resubmit</button>
      </div>}
      {item.editable && editId === item.id && <Composer member={member} retryAt={limit} edit={item} onClose={() => setEditId(null)} onSubmitted={(result, label) => { setEditId(null); onSubmitted(result, label); void mutate() }} />}
      {item.depth === 0 && item.status !== 'removed' && <DeleteCommunityPost role={member.role} id={item.id} onDeleted={async () => {
        await mutate(current => current && { ...current, rows: current.rows.filter(row => row.id !== item.id && row.threadId !== item.id) }, { revalidate: false })
        void mutate()
      }} />}
    </article>)}
    <CommunityPager page={page} hasMore={(data?.rows.length ?? 0) > 20} setPage={setPage} />
  </section>
}
