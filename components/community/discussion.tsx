'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Flag, Heart, MessageCircle, MessagesSquare, Plus, UserRound } from 'lucide-react'
import { CommunityContent } from './content'
import useSWR from 'swr'
import { Button } from '@/components/ui/button'
import { communityDisplayName, reportReasons, type Listing, type Member, type OnSubmitted, type Post } from '@/lib/community/types'
import { DeleteCommunityPost } from './delete-post'
import { communityPath, communityRequest } from './request'
import { Composer } from './composer'
import { CommunityPager } from './moderation'

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })

export function Discussion({ member, thread, retryAt, onSubmitted }: { member: Member; thread?: string; retryAt: string | null; onSubmitted: OnSubmitted }) {
  const router = useRouter()
  const [removed, setRemoved] = useState(false)
  const [page, setPage] = useState(0)
  const [composer, setComposer] = useState(false)
  const scope = thread ? `thread?id=${thread}&offset=${page * 20}` : `feed?offset=${page * 20}`
  const { data, error, isLoading, mutate } = useSWR([member.cacheKey, scope], () => communityRequest<Listing<Post>>(member.role, scope), { shouldRetryOnError: false })
  const limit = [retryAt, data?.retryAt].filter((value): value is string => !!value).sort().at(-1) ?? null
  const submitted: OnSubmitted = (result, label) => {
    setComposer(false); onSubmitted(result, label)
    if (result.status !== 'published') return
    if (!thread && page !== 0) setPage(0)
    else void mutate()
  }
  async function deleted(id: string) {
    if (thread) {
      setRemoved(true)
      router.replace(communityPath(member.role))
      return
    }
    await mutate(current => current && { ...current, rows: current.rows.filter(post => post.id !== id) }, { revalidate: false })
    void mutate()
  }
  if (removed) return <p role="status" className="text-sm">Post deleted. Returning to discussions…</p>

  return <section aria-label={thread ? 'Discussion thread' : 'Community feed'} className="flex flex-col gap-4">
    {thread ? <Link href={communityPath(member.role)} className="inline-flex items-center gap-2 self-start text-sm font-medium underline underline-offset-4"><ArrowLeft size={16} aria-hidden="true" /> Back to discussions</Link> : <div className="flex flex-wrap items-center justify-between gap-3 px-1">
      <div className="flex flex-col gap-0.5"><h2 className="text-xl font-semibold">Latest discussions</h2><p className="text-sm text-muted-foreground">Questions, ideas, and study tips</p></div>
      {!composer && <Button onClick={() => setComposer(true)}><Plus data-icon="inline-start" aria-hidden="true" /> New post</Button>}
    </div>}
    {!thread && composer && <Composer member={member} retryAt={limit} onSubmitted={submitted} onClose={() => setComposer(false)} />}
    {error && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground"><p role="alert" className="text-sm">{error.message}</p><Button variant="outline" size="sm" onClick={() => void mutate()}>Try again</Button></div>}
    {isLoading && <p role="status">Loading {thread ? 'discussion' : 'posts'}…</p>}
    {!error && data?.target && <>
      <PostCard post={data.target} member={member} changed={() => void mutate()} deleted={id => void deleted(id)} />
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Comments</h2><Button onClick={() => setComposer(!composer)} aria-expanded={composer}>{composer ? 'Close composer' : 'Add a comment'}</Button></div>
      {composer && <Composer member={member} retryAt={limit} target={data.target} onSubmitted={submitted} />}
    </>}
    {!error && data && !data.rows.length && <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-card p-7 text-center text-card-foreground">
      <span className="grid size-10 place-items-center rounded-xl bg-muted text-muted-foreground"><MessagesSquare size={18} aria-hidden="true" /></span>
      <h3 className="text-base font-semibold">{thread ? 'No comments yet' : 'No discussions yet'}</h3>
      <p className="max-w-xs text-pretty text-sm text-muted-foreground">{thread ? 'Add a helpful explanation or ask a follow-up question.' : 'Start with a question about something you’re learning.'}</p>
    </div>}
    {!error && data?.rows.slice(0, 20).map(post => thread ? <Comment key={post.id} post={post} member={member} retryAt={limit} onSubmitted={(retry, label) => { onSubmitted(retry, label); void mutate() }} /> : <PostCard key={post.id} post={post} member={member} feed changed={() => void mutate()} deleted={id => void deleted(id)} />)}
    {!error && <CommunityPager page={page} hasMore={(data?.rows.length ?? 0) > 20} setPage={setPage} />}
  </section>
}

function Comment({ post, member, retryAt, onSubmitted }: { post: Post; member: Member; retryAt: string | null; onSubmitted: OnSubmitted }) {
  const [open, setOpen] = useState(false)
  const [reply, setReply] = useState(false)
  const [page, setPage] = useState(0)
  const scope = `replies?id=${post.id}&offset=${page * 20}`
  const { data, error, isLoading, mutate } = useSWR(open ? [member.cacheKey, scope] : null, () => communityRequest<Listing<Post>>(member.role, scope), { shouldRetryOnError: false })
  return <div className="flex flex-col gap-3">
    <PostCard post={post} member={member}>
      <Button size="sm" variant="ghost" aria-expanded={reply} onClick={() => setReply(!reply)}>{reply ? 'Close reply' : 'Reply'}</Button>
      {post.responses > 0 && <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide replies' : `View replies (${post.responses})`}</Button>}
    </PostCard>
    {(reply || open) && <div className="flex flex-col gap-3 border-s-2 border-border ps-3 sm:ps-5">
      {reply && <Composer member={member} target={post} retryAt={retryAt} onSubmitted={(result, label) => { setReply(false); onSubmitted(result, label); if (result.status === 'published') { setOpen(true); void mutate() } }} />}
      {open && isLoading && <p role="status">Loading replies…</p>}
      {open && error && <p role="alert" className="text-destructive">{error.message}</p>}
      {open && !error && data?.rows.slice(0, 20).map(item => <PostCard post={item} member={member} key={item.id} />)}
      {open && !error && <CommunityPager page={page} hasMore={(data?.rows.length ?? 0) > 20} setPage={setPage} />}
    </div>}
  </div>
}

function PostCard({ post, member, feed, changed, deleted, children }: { post: Post; member: Member; feed?: boolean; changed?: () => void; deleted?: (id: string) => void; children?: React.ReactNode }) {
  const [report, setReport] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const url = `${communityPath(member.role)}?thread=${post.id}`
  async function action(name: 'like' | 'unlike' | 'report') {
    setBusy(true); setMessage(''); setError('')
    try {
      await communityRequest(member.role, 'interact', { id: post.id, action: name, ...(name === 'report' ? { reason } : {}) })
      if (name === 'report') { setMessage('Report sent privately to the teacher team.'); setReport(false) }
      else changed?.()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update this item.') }
    finally { setBusy(false) }
  }
  return <article className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-5">
    <div className="flex items-center gap-3 text-sm text-muted-foreground">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"><UserRound size={17} aria-hidden="true" /></span>
      <div className="flex min-w-0 flex-col gap-0.5"><bdi className="wrap-break-word font-semibold text-card-foreground">{communityDisplayName(post)}</bdi><time dateTime={post.publishedAt}>{date.format(new Date(post.publishedAt))}</time></div>
    </div>
    {post.depth === 0 && <>
      <div className="flex flex-wrap gap-2 text-sm font-medium"><span className="rounded-md bg-accent px-2 py-0.5 text-accent-foreground">{post.kind}</span><span className="rounded-md border border-border px-2 py-0.5 text-muted-foreground">{post.subject}</span></div>
      <h2 dir="auto" className="wrap-break-word text-pretty text-xl font-semibold">{feed ? <Link className="hover:underline" href={url}>{post.title}</Link> : post.title}</h2>
    </>}
    <CommunityContent item={post} role={member.role} compact={feed} />
    <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
      {!post.depth && <Button size="sm" variant={post.liked ? 'secondary' : 'outline'} aria-pressed={post.liked} disabled={busy} onClick={() => void action(post.liked ? 'unlike' : 'like')}><Heart data-icon="inline-start" aria-hidden="true" /> Like ({post.likes})</Button>}
      {feed && <Link href={url} className="inline-flex items-center gap-2 rounded-md px-2 py-2 text-sm font-medium underline-offset-4 hover:underline"><MessageCircle size={16} aria-hidden="true" /> Discussion ({post.responses})</Link>}
      {children}
      <Button type="button" size="sm" variant="ghost" aria-expanded={report} onClick={() => setReport(!report)}><Flag data-icon="inline-start" aria-hidden="true" /> Report</Button>
      {deleted && post.depth === 0 && (post.own || member.role === 'teacher') && <DeleteCommunityPost role={member.role} id={post.id} onDeleted={() => deleted(post.id)} />}
    </div>
    {report && <div className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">Reason for report<select value={reason} onChange={event => setReason(event.target.value)} className="max-w-full rounded border border-input bg-background px-2 py-1 text-foreground"><option value="">Choose a reason</option>{Object.entries(reportReasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <Button size="sm" disabled={!reason || busy} onClick={() => void action('report')}>Send report privately</Button>
    </div>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </article>
}
