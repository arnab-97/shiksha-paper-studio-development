'use client'

import { useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { Button } from '@/components/ui/button'
import { communityDisplayName, feedback, type Listing, type Member, type OnSubmitted, type Submission } from '@/lib/community/types'
import { DeleteCommunityPost } from './delete-post'
import { Composer } from './composer'
import { CommunityContent } from './content'
import { CommunityPager } from './moderation'
import { communityPath, communityRequest } from './request'

const statuses = { checking: 'Checking with AI', review: 'Awaiting teacher review', changes: 'Needs changes', published: 'Published', removed: 'Removed' }

export function Submissions({ member, retryAt, onSubmitted }: { member: Member; retryAt: string | null; onSubmitted: OnSubmitted }) {
  const [page, setPage] = useState(0)
  const [editId, setEditId] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState('')
  const scope = `mine?offset=${20 * page}`
  const { data, error, isLoading, mutate } = useSWR([member.cacheKey, scope], () => communityRequest<Listing<Submission>>(member.role, scope), { refreshInterval: 10000, shouldRetryOnError: false })
  const limit = [retryAt, data?.retryAt].filter((value): value is string => !!value).sort().at(-1) ?? null
  const checking = !!data?.rows.some(item => item.status === 'checking')
  async function refreshStatus() {
    if (refreshing) return
    setRefreshing(true); setRefreshError('')
    try { await communityRequest(member.role, 'recover-reviews', { queue: false }); await mutate() }
    catch (cause) { setRefreshError(cause instanceof Error ? cause.message : 'Could not refresh the review status.') }
    finally { setRefreshing(false) }
  }
  return <section aria-labelledby="private-submissions" className="flex flex-col gap-4">
    <div><h2 id="private-submissions" className="text-xl font-semibold">My activity</h2><p className="text-sm text-muted-foreground">Your posts, comments, and replies in Study Circle.</p></div>
    {isLoading && <p role="status">Loading your activity…</p>}
    {error && <p role="alert" className="text-destructive">{error.message}</p>}
    {checking && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 p-3 text-sm">
      <p className="text-muted-foreground">AI is checking your submission. Most checks finish in a few seconds.</p>
      <Button type="button" size="sm" variant="outline" disabled={refreshing} onClick={() => void refreshStatus()}>{refreshing ? 'Refreshing…' : 'Refresh status'}</Button>
    </div>}
    {refreshError && <p role="alert" className="text-destructive">{refreshError}</p>}
    {data && !data.rows.length && <p className="rounded-xl border border-dashed border-border p-5 text-muted-foreground">Your published posts and replies will appear here.</p>}
    {!error && data?.rows.slice(0, 20).map(item => <article key={item.id} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2"><h3 dir="auto" className="min-w-0 wrap-break-word font-semibold">{item.title ?? (item.depth === 2 ? 'Reply' : item.depth === 1 ? 'Comment' : 'Post')}</h3><span className="rounded-md bg-muted px-2 py-1 text-sm text-muted-foreground">{statuses[item.status]}</span></div>
      <p className="wrap-break-word text-sm text-muted-foreground">By <bdi>{communityDisplayName(item)}</bdi></p>
      {item.body && <CommunityContent item={item} role={member.role} />}
      {item.reason && <p className="text-sm text-muted-foreground">{feedback[item.reason]}</p>}
      {item.threadId && <Link href={`${communityPath(member.role)}?thread=${item.threadId}`} className="self-start text-sm font-medium underline underline-offset-4">Open published discussion</Link>}
      {item.editable && editId !== item.id && <Button variant="outline" className="self-start" onClick={() => setEditId(item.id)}>Edit and resubmit</Button>}
      {item.editable && editId === item.id && <Composer member={member} retryAt={limit} edit={item} onClose={() => setEditId(null)} onSubmitted={(result, label) => { setEditId(null); onSubmitted(result, label); void mutate() }} />}
      {item.depth === 0 && <DeleteCommunityPost role={member.role} id={item.id} onDeleted={() => {
        void mutate(current => current && { ...current, rows: current.rows.filter(row => row.id !== item.id && row.threadId !== item.id) })
      }} />}
    </article>)}
    <CommunityPager page={page} hasMore={(data?.rows.length ?? 0) > 20} setPage={setPage} />
  </section>
}
