'use client'

import { useCallback, useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Flag, Heart, MessageCircle, MessagesSquare, Plus } from 'lucide-react'
import useSWR from 'swr'
import { cn } from '@/lib/utils'
import { CommunityContent } from './content'
import { CommunityAvatar } from './avatar'
import { ReviewProgressPanel } from './review-checklist'
import { communityDisplayName, reportReasons, type Listing, type Member, type OnSubmitted, type Post, type Submission } from '@/lib/community/types'
import { DeleteCommunityPost } from './delete-post'
import { communityPath, communityRequest } from './request'
import { CommunityPager } from './moderation'

const Composer = dynamic(() => import('./composer').then(module => module.Composer), {
  ssr: false,
  loading: () => <div className="sc-card" role="status"><div className="sc-skel-lines" aria-hidden="true"><span className="sc-skeleton" style={{ height: 14, width: '30%' }} /><span className="sc-skeleton" style={{ height: 44 }} /><span className="sc-skeleton" style={{ height: 40, width: '40%' }} /></div><span className="sr-only">Opening the composer…</span></div>,
})

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })

function FeedSkeleton() {
  return <div className="sc-stack" aria-hidden="true">
    {[0, 1].map(item => <div key={item} className="sc-card">
      <div className="sc-skel-head">
        <span className="sc-skeleton" style={{ width: 40, height: 40, borderRadius: '50%' }} />
        <div className="sc-skel-lines" style={{ flex: 1 }}>
          <span className="sc-skeleton" style={{ height: 12, width: '34%' }} />
          <span className="sc-skeleton" style={{ height: 10, width: '20%' }} />
        </div>
      </div>
      <span className="sc-skeleton" style={{ height: 22, width: '68%' }} />
      <span className="sc-skeleton" style={{ height: 12, width: '100%' }} />
      <span className="sc-skeleton" style={{ height: 12, width: '86%' }} />
    </div>)}
  </div>
}

type ReviewNotice = { id: string; status: Submission['status']; reason?: string | null; label: string }

type FeedFilter = 'all' | 'tip' | 'doubt' | 'other'
const FEED_FILTERS: { id: FeedFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'tip', label: 'Study tip' },
  { id: 'doubt', label: 'Doubt' },
  { id: 'other', label: 'Other' },
]

export function Discussion({ member, thread, retryAt, onSubmitted }: { member: Member; thread?: string; retryAt: string | null; onSubmitted: OnSubmitted }) {
  const router = useRouter()
  const [removed, setRemoved] = useState(false)
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('all')
  const [page, setPage] = useState(0)
  const [composer, setComposer] = useState(false)
  const [review, setReview] = useState<ReviewNotice | null>(null)
  const scope = thread ? `thread?id=${thread}&offset=${page * 20}` : `feed?offset=${page * 20}`
  const { data, error, isLoading, mutate } = useSWR([member.cacheKey, scope], () => communityRequest<Listing<Post>>(member.role, scope), { shouldRetryOnError: false })
  const limit = [retryAt, data?.retryAt].filter((value): value is string => !!value).sort().at(-1) ?? null
  const visiblePosts = (data?.rows ?? []).slice(0, 20).filter(post => {
    if (feedFilter === 'tip') return post.kind === 'Study tip'
    if (feedFilter === 'doubt') return post.kind === 'Question'
    if (feedFilter === 'other') return post.subject === 'Other'
    return true
  })

  const refreshPublished = useCallback((status: Submission['status']) => {
    if (status !== 'published') return
    if (!thread && page !== 0) setPage(0)
    else void mutate()
  }, [mutate, page, thread])

  const submitted: OnSubmitted = (result, label) => {
    setComposer(false)
    onSubmitted(result, label)
    setReview({ id: result.itemId, status: result.status, reason: null, label })
    if (result.status === 'published') refreshPublished('published')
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
  if (removed) return <p role="status" className="sc-muted">Post deleted. Returning to discussions…</p>

  return <section aria-label={thread ? 'Discussion thread' : 'Community feed'} className="sc-stack">
    {thread
      ? <Link href={communityPath(member.role)} className="sc-back"><ArrowLeft size={16} aria-hidden="true" /> Back to discussions</Link>
      : <div className="sc-section-head">
        <div className="sc-section-title"><h2>Latest discussions</h2><p>Questions, ideas, and study tips from your school community</p></div>
        {!composer && <button type="button" className="sc-btn sc-btn-primary" onClick={() => setComposer(true)}><Plus size={16} aria-hidden="true" /> New post</button>}
      </div>}
    {!thread && <div className="sc-feed-filters" role="group" aria-label="Filter discussions">
      {FEED_FILTERS.map(option => <button key={option.id} type="button" aria-pressed={feedFilter === option.id} onClick={() => setFeedFilter(option.id)}>{option.label}</button>)}
    </div>}
    {!thread && composer && <Composer member={member} retryAt={limit} onSubmitted={submitted} onClose={() => setComposer(false)} />}
    {review && <ReviewProgressPanel
      key={review.id}
      member={member}
      item={{ id: review.id, status: review.status, reason: review.reason }}
      label={review.label}
      onSettled={refreshPublished}
      onDismiss={() => setReview(null)}
    />}
    {error && <div className="sc-card">
      <p role="alert" className="sc-error">{error.message}</p>
      <div><button type="button" className="sc-btn sc-btn-outline sc-btn-sm" onClick={() => void mutate()}>Try again</button></div>
    </div>}
    {isLoading && <><p role="status" className="sr-only">Loading {thread ? 'discussion' : 'posts'}…</p><FeedSkeleton /></>}
    {!error && data?.target && <>
      <PostCard post={data.target} member={member} changed={() => void mutate()} deleted={id => void deleted(id)} />
      <div className="sc-section-head">
        <div className="sc-section-title"><h2>Comments</h2></div>
        <button type="button" className={composer ? 'sc-btn sc-btn-outline' : 'sc-btn sc-btn-primary'} onClick={() => setComposer(!composer)} aria-expanded={composer}>{composer ? 'Close composer' : 'Add a comment'}</button>
      </div>
      {composer && <Composer member={member} retryAt={limit} target={data.target} onSubmitted={submitted} />}
    </>}
    {!error && data && (!data.rows.length || (!thread && visiblePosts.length === 0)) && <div className="sc-empty">
      <span className="sc-empty-icon"><MessagesSquare size={20} aria-hidden="true" /></span>
      <h3>{thread ? 'No comments yet' : data.rows.length ? 'Nothing in this filter yet' : 'No discussions yet'}</h3>
      <p>{thread ? 'Add a helpful explanation or ask a follow-up question.' : data.rows.length ? 'Try another discussion filter to see more from your school community.' : 'Start with a question about something you’re learning.'}</p>
    </div>}
    {!error && (thread ? (data?.rows ?? []).slice(0, 20) : visiblePosts).map(post => thread
      ? <Comment key={post.id} post={post} member={member} retryAt={limit} onSubmitted={(retry, label) => { onSubmitted(retry, label); void mutate() }} />
      : <PostCard key={post.id} post={post} member={member} feed changed={() => void mutate()} deleted={id => void deleted(id)} />)}
    {!error && <CommunityPager page={page} hasMore={(data?.rows.length ?? 0) > 20} setPage={setPage} />}
  </section>
}

function Comment({ post, member, retryAt, onSubmitted }: { post: Post; member: Member; retryAt: string | null; onSubmitted: OnSubmitted }) {
  const [open, setOpen] = useState(false)
  const [reply, setReply] = useState(false)
  const [page, setPage] = useState(0)
  const scope = `replies?id=${post.id}&offset=${page * 20}`
  const { data, error, isLoading, mutate } = useSWR(open ? [member.cacheKey, scope] : null, () => communityRequest<Listing<Post>>(member.role, scope), { shouldRetryOnError: false })
  return <div className="sc-comment-wrap">
    <PostCard post={post} member={member}>
      <button type="button" className="sc-btn sc-btn-ghost sc-btn-sm" aria-expanded={reply} onClick={() => setReply(!reply)}>{reply ? 'Close reply' : 'Reply'}</button>
      {post.responses > 0 && <button type="button" className="sc-btn sc-btn-ghost sc-btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide replies' : `View replies (${post.responses})`}</button>}
    </PostCard>
    {(reply || open) && <div className="sc-thread-children">
      {reply && <Composer member={member} target={post} retryAt={retryAt} onSubmitted={(result, label) => { setReply(false); onSubmitted(result, label); if (result.status === 'published') { setOpen(true); void mutate() } }} />}
      {open && isLoading && <div className="sc-skeleton" aria-hidden="true" style={{ height: 56 }} />}
      {open && isLoading && <p role="status" className="sr-only">Loading replies…</p>}
      {open && error && <p role="alert" className="sc-error">{error.message}</p>}
      {open && !error && data?.rows.slice(0, 20).map(item => <PostCard post={item} member={member} key={item.id} />)}
      {open && !error && <CommunityPager page={page} hasMore={(data?.rows.length ?? 0) > 20} setPage={setPage} />}
    </div>}
  </div>
}

function PostCard({ post, member, feed, changed, deleted, children }: { post: Post; member: Member; feed?: boolean; changed?: () => void; deleted?: (id: string) => void; children?: React.ReactNode }) {
  const [report, setReport] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [likeBusy, setLikeBusy] = useState(false)
  const [liked, setLiked] = useState(post.liked)
  const [likes, setLikes] = useState(post.likes)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const url = `${communityPath(member.role)}?thread=${post.id}`

  useEffect(() => { setLiked(post.liked); setLikes(post.likes) }, [post.liked, post.likes])

  async function toggleLike() {
    if (likeBusy) return
    const next = !liked
    const previous = { liked, likes }
    setLiked(next); setLikes(Math.max(0, likes + (next ? 1 : -1))); setLikeBusy(true); setError('')
    try {
      await communityRequest(member.role, 'interact', { id: post.id, action: next ? 'like' : 'unlike' })
      changed?.()
    } catch (cause) {
      setLiked(previous.liked); setLikes(previous.likes)
      setError(cause instanceof Error ? cause.message : 'Could not update this post.')
    } finally { setLikeBusy(false) }
  }

  async function reportPost() {
    setBusy(true); setMessage(''); setError('')
    try {
      await communityRequest(member.role, 'interact', { id: post.id, action: 'report', reason })
      setMessage('Report sent privately to the teacher team.'); setReport(false); setReason('')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not send this report.') }
    finally { setBusy(false) }
  }

  return <article className={cn('sc-post', post.depth > 0 && 'sc-post-reply')}>
    <header className="sc-post-head">
      <CommunityAvatar role={member.role} lookupId={post.id} version={post.avatarVersion} name={post.displayName} size={post.depth > 0 ? 'sm' : 'md'} />
      <div className="sc-post-who">
        <bdi className="sc-post-author">{communityDisplayName(post)}</bdi>
        <span className="sc-post-meta">
          <time dateTime={post.publishedAt}>{date.format(new Date(post.publishedAt))}</time>
          <span className="sc-role">{post.role === 'teacher' ? 'Teacher' : 'Student'}</span>
        </span>
      </div>
    </header>
    {post.depth === 0 && <>
      <div className="sc-badges">
        {post.kind && <span className="sc-badge sc-badge-kind">{post.kind}</span>}
        {post.subject && <span className="sc-badge sc-badge-subject">{post.subject}</span>}
      </div>
      <h2 dir="auto" className="sc-post-title">{feed ? <Link href={url}>{post.title}</Link> : post.title}</h2>
    </>}
    <CommunityContent item={post} role={member.role} compact={feed} />
    <div className="sc-post-actions">
      {!post.depth && <button
        type="button"
        className="sc-btn sc-btn-sm sc-like"
        aria-pressed={liked}
        aria-label={`${liked ? 'Unlike' : 'Like'} this post`}
        disabled={likeBusy}
        onClick={() => void toggleLike()}
      >
        <Heart className="sc-like-icon" size={17} aria-hidden="true" />
        <span>{liked ? 'Liked' : 'Like'}</span>
        <span className="sc-like-count">{likes}</span>
      </button>}
      {feed && <Link href={url} className="sc-btn sc-btn-ghost sc-btn-sm"><MessageCircle size={16} aria-hidden="true" /> Discussion ({post.responses})</Link>}
      {children}
      <button type="button" className="sc-btn sc-btn-ghost sc-btn-sm" aria-expanded={report} onClick={() => setReport(!report)}><Flag size={15} aria-hidden="true" /> Report</button>
      {deleted && post.depth === 0 && (post.own || member.role === 'teacher') && <DeleteCommunityPost role={member.role} id={post.id} onDeleted={() => deleted(post.id)} />}
    </div>
    {report && <div className="sc-report">
      <label className="sc-field">Reason for report
        <select className="sc-select" value={reason} onChange={event => setReason(event.target.value)}>
          <option value="">Choose a reason</option>
          {Object.entries(reportReasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <button type="button" className="sc-btn sc-btn-primary sc-btn-sm" disabled={!reason || busy} onClick={() => void reportPost()}>{busy ? 'Sending…' : 'Send report privately'}</button>
    </div>}
    {error && <p role="alert" className="sc-error">{error}</p>}
    {message && <p role="status" className="sc-note">{message}</p>}
  </article>
}
