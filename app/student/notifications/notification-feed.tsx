'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import Link from 'next/link'
import { AlertTriangle, BookOpen, BookOpenCheck, ChartNoAxesColumnIncreasing, MessagesSquare, Sparkles } from 'lucide-react'
import useSWR from 'swr'

export type InboxNotice = { id: string; assessment_id: string; kind: 'exam' | 'result'; title: string; created_at: string; read_at: string | null }
export type PortalNotice = { id: string; kind: 'storybook_published' | 'daily_syllabus_fact' | 'missed_exam_alert'; title: string; body: string; link_href: string | null; metadata: Record<string, unknown>; read_at: string | null; created_at: string }
export type CommunityNotice = { id: string; thread_id?: string; kind: 'community' | 'comment' | 'reply'; title: string; created_at: string; read_at: string | null }
export type DailyFact = { id: string | null; subject: string; fact: string; source: string; date: string }

export type InboxData = {
  notices: InboxNotice[]
  releaseUnread?: number
  portalNotices: PortalNotice[]
  portalUnread?: number
  portalUnavailable?: boolean
  dailyFact?: DailyFact | null
  communityNotices: CommunityNotice[]
  communityUnread: number
  communityMore: boolean
  communityUnavailable: boolean
  deviceEnabled: boolean
}

export type FeedSource = 'release' | 'portal' | 'community'
export type FeedCategoryKey = 'exams' | 'storybooks' | 'syllabus' | 'community'
export type FeedFilter = 'all' | 'exams' | 'storybooks' | 'syllabus' | 'community'
export type FeedItem = { key: string; source: FeedSource; id: string; category: FeedCategoryKey; kind: string; label: string; title: string; body: string; href: string; createdAt: string; read: boolean }

export const FEED_FILTERS: { id: FeedFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'exams', label: 'Exams' },
  { id: 'storybooks', label: 'Storybooks' },
  { id: 'syllabus', label: 'Syllabus Facts' },
  { id: 'community', label: 'Community' },
]

export const inboxEndpoint = '/api/student/notifications'
export const summaryKey = ['portal-notifications-summary'] as const

export async function fetchInbox() {
  const response = await fetch(inboxEndpoint, { cache: 'no-store' })
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(result?.error || 'Notifications could not be loaded.')
  return result as InboxData
}

export function useNotificationSummary() {
  const summary = useSWR<{ unread: number }>(summaryKey, async () => {
    const response = await fetch(`${inboxEndpoint}?summary=all`, { cache: 'no-store' })
    if (!response.ok) throw new Error('Unread count could not be loaded.')
    return await response.json() as { unread: number }
  }, { refreshInterval: 30_000, revalidateOnFocus: true, refreshWhenHidden: false, shouldRetryOnError: false })
  const { mutate } = summary
  useEffect(() => {
    const refresh = (event: MessageEvent) => { if (event.data?.type === 'student-release' || event.data?.type === 'student-notification') void mutate() }
    navigator.serviceWorker?.addEventListener('message', refresh)
    return () => navigator.serviceWorker?.removeEventListener('message', refresh)
  }, [mutate])
  return summary
}

export function buildFeed(inbox: InboxData | undefined): FeedItem[] {
  if (!inbox) return []
  const items: FeedItem[] = [
    ...(inbox.notices ?? []).map(notice => {
      const result = notice.kind === 'result'
      return {
        key: `release:${notice.id}`, source: 'release' as const, id: notice.id, category: 'exams' as const, kind: notice.kind,
        label: result ? 'Result released' : 'Exam released', title: notice.title, body: '',
        href: result ? `/student/results#assessment-result-${notice.assessment_id}` : `/student/assessments#assessment-access-${notice.assessment_id}`, createdAt: notice.created_at, read: Boolean(notice.read_at),
      }
    }),
    ...(inbox.portalNotices ?? []).map(notice => {
      const subject = typeof notice.metadata?.subject === 'string' ? notice.metadata.subject : 'Syllabus'
      if (notice.kind === 'storybook_published') return { key: `portal:${notice.id}`, source: 'portal' as const, id: notice.id, category: 'storybooks' as const, kind: notice.kind, label: 'Storybook published', title: notice.title, body: notice.body, href: notice.link_href || '/student/storybooks', createdAt: notice.created_at, read: Boolean(notice.read_at) }
      if (notice.kind === 'daily_syllabus_fact') return { key: `portal:${notice.id}`, source: 'portal' as const, id: notice.id, category: 'syllabus' as const, kind: notice.kind, label: `Daily fact · ${subject}`, title: notice.title, body: notice.body, href: notice.link_href || '/student/assessments#daily-fact', createdAt: notice.created_at, read: Boolean(notice.read_at) }
      return { key: `portal:${notice.id}`, source: 'portal' as const, id: notice.id, category: 'exams' as const, kind: notice.kind, label: 'Missed exam', title: notice.title, body: notice.body, href: notice.link_href || '/student/assessments', createdAt: notice.created_at, read: Boolean(notice.read_at) }
    }),
    ...(inbox.communityNotices ?? []).map(notice => ({
      key: `community:${notice.id}`, source: 'community' as const, id: notice.id, category: 'community' as const, kind: notice.kind,
      label: notice.kind === 'comment' ? 'New comment' : notice.kind === 'reply' ? 'New reply' : 'New discussion',
      title: notice.title, body: '', href: `/student/community?thread=${notice.thread_id ?? ''}`, createdAt: notice.created_at, read: Boolean(notice.read_at),
    })),
  ]
  return items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
}

export function applyRead(inbox: InboxData, batch: FeedItem[], readAt: string): InboxData {
  const read = new Set(batch.map(item => `${item.source}:${item.id}`))
  return {
    ...inbox,
    notices: inbox.notices.map(notice => read.has(`release:${notice.id}`) && !notice.read_at ? { ...notice, read_at: readAt } : notice),
    portalNotices: inbox.portalNotices.map(notice => read.has(`portal:${notice.id}`) && !notice.read_at ? { ...notice, read_at: readAt } : notice),
    communityNotices: inbox.communityNotices.map(notice => read.has(`community:${notice.id}`) && !notice.read_at ? { ...notice, read_at: readAt } : notice),
  }
}

const timeFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
const dateFormat = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone: 'Asia/Kolkata' })

function dateGroup(value: string, now: number) {
  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) return 'Earlier'
  const date = dateFormat.format(timestamp)
  if (date === dateFormat.format(now)) return 'Today'
  if (date === dateFormat.format(now - 86_400_000)) return 'Yesterday'
  return 'Earlier'
}

function FeedIcon({ category }: { category: FeedCategoryKey }) {
  if (category === 'storybooks') return <BookOpen size={18} aria-hidden="true" />
  if (category === 'syllabus') return <Sparkles size={18} aria-hidden="true" />
  if (category === 'community') return <MessagesSquare size={18} aria-hidden="true" />
  return <BookOpenCheck size={18} aria-hidden="true" />
}

export function FilterPills({ value, onChange, counts }: { value: FeedFilter; onChange: (next: FeedFilter) => void; counts?: Partial<Record<FeedFilter, number>> }) {
  return <div className="ntf-filters" role="group" aria-label="Filter notifications">
    {FEED_FILTERS.map(filter => <button key={filter.id} type="button" className="ntf-filter" aria-pressed={value === filter.id} onClick={() => onChange(filter.id)}>
      {filter.label}{counts && counts[filter.id] ? <span className="ntf-filter-count">{counts[filter.id]}</span> : null}
    </button>)}
  </div>
}

export function FeedList({ items, markRead, scrollRoot, compact = false, emptyText, onOpen }: { items: FeedItem[]; markRead: (batch: FeedItem[]) => void; scrollRoot?: RefObject<HTMLElement | null>; compact?: boolean; emptyText: string; onOpen?: () => void }) {
  const listRef = useRef<HTMLUListElement>(null)
  const byKey = useRef(new Map<string, FeedItem>())
  const handled = useRef(new Set<string>())
  const pending = useRef(new Map<string, FeedItem>())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const markRef = useRef(markRead)
  const [faded, setFaded] = useState<Set<string>>(new Set())
  byKey.current = new Map(items.map(item => [item.key, item]))
  markRef.current = markRead

  const flush = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null }
    const batch = [...pending.current.values()]
    pending.current.clear()
    if (batch.length) markRef.current(batch)
  }, [])

  const queue = useCallback((item: FeedItem) => {
    if (item.read || handled.current.has(item.key)) return
    handled.current.add(item.key)
    pending.current.set(item.key, item)
    setFaded(previous => { if (previous.has(item.key)) return previous; const next = new Set(previous); next.add(item.key); return next })
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(flush, 320)
  }, [flush])

  useEffect(() => {
    const nodes = listRef.current?.querySelectorAll<HTMLElement>('[data-feed-key]') ?? []
    if (typeof IntersectionObserver === 'undefined') {
      items.forEach(item => queue(item))
      flush()
      return
    }
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const key = (entry.target as HTMLElement).dataset.feedKey
        const item = key ? byKey.current.get(key) : undefined
        if (item) queue(item)
        observer.unobserve(entry.target)
      }
    }, { root: scrollRoot?.current ?? null, threshold: 0.45 })
    nodes.forEach(node => observer.observe(node))
    return () => { observer.disconnect(); flush() }
  }, [items, queue, flush, scrollRoot])

  if (!items.length) return <div className="ntf-empty"><span aria-hidden="true"><BookOpenCheck size={20} /></span><p>{emptyText}</p></div>

  const now = Date.now()
  return <ul ref={listRef} className={`ntf-list${compact ? ' ntf-list-compact' : ''}`}>
    {items.flatMap((item, index) => {
      const unread = !item.read && !faded.has(item.key)
      const group = dateGroup(item.createdAt, now)
      const heading = !compact && (index === 0 || dateGroup(items[index - 1].createdAt, now) !== group)
      return [heading ? <li className="ntf-date-heading" key={`heading:${item.key}`}><h3>{group}</h3></li> : null, <li key={item.key} data-feed-key={item.key} className={`ntf-item ntf-item-${item.category}${unread ? ' ntf-item-unread' : ''}`}>
        <span className={`ntf-icon ntf-icon-${item.category}`}><FeedIcon category={item.category} /></span>
        <div className="ntf-copy">
          <span className="ntf-label">{item.label}</span>
          <Link className="ntf-title" href={item.href} onClick={() => { if (!item.read) { queue(item); flush() } }} onNavigate={onOpen}>{item.title}</Link>
          {item.body && <p className="ntf-body">{item.body}</p>}
          <time className="ntf-time" dateTime={item.createdAt}>{timeFormat.format(new Date(item.createdAt))}</time>
        </div>
        <span className={`ntf-dot${unread ? '' : ' ntf-dot-read'}`} aria-hidden="true" />
        {unread && <span className="sr-only">Unread</span>}
      </li>]
    })}
  </ul>
}

export function useFilteredFeed(inbox: InboxData | undefined, filter: FeedFilter) {
  const items = useMemo(() => buildFeed(inbox), [inbox])
  const filtered = useMemo(() => filter === 'all' ? items : items.filter(item => item.category === filter), [items, filter])
  return { items, filtered }
}
