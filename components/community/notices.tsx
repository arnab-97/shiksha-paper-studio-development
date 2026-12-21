'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Bell, MessagesSquare } from 'lucide-react'
import useSWR, { useSWRConfig } from 'swr'
import { Button } from '@/components/ui/button'
import type { Member, Notice, Role } from '@/lib/community/types'
import { CommunityPager } from './moderation'
import { communityPath, communityRequest } from './request'

const poll = { refreshInterval: 30_000, shouldRetryOnError: false }
const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })
const unreadKey = (role: Role) => ['community-unread', role] as const

export function StudentCommunityLink({ current = false }: { current?: boolean }) {
  const { data, error } = useSWR(['community-member', 'student'], () => communityRequest<Member>('student', 'member'), { shouldRetryOnError: false })
  if (!data || error) return null
  return <Link className="field-nav-link" href="/student/community" aria-current={current ? 'page' : undefined}><MessagesSquare size={18} aria-hidden="true" /> Community</Link>
}

export function CommunityBell({ role, current = false }: { role: Role; current?: boolean }) {
  const { data, error } = useSWR(unreadKey(role), async () => {
    if (role === 'teacher') return communityRequest<{ unread: number }>(role, 'unread')
    const response = await fetch('/api/student/notifications?summary=community', { cache: 'no-store' })
    return response.ok ? await response.json() as { unread: number } : { unread: 0 }
  }, poll)
  const unread = error ? 0 : data?.unread ?? 0
  const label = `${role === 'student' ? 'Notifications' : 'Community inbox'}${unread ? ` · ${unread} unread community notices` : ''}`
  return <Link className={role === 'student' ? 'field-notifications-link relative' : 'icon-button relative'} href={role === 'student' ? '/student/notifications' : '/community?view=inbox'} aria-label={label} aria-current={current ? 'page' : undefined} title={label}>
    <Bell size={19} aria-hidden="true" />
    {unread > 0 && <span aria-hidden="true" className="absolute -end-1 -top-1 rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">{unread > 99 ? '99+' : unread}</span>}
  </Link>
}

export function CommunityInbox({ member }: { member: Member }) {
  const [page, setPage] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const { mutate: revalidate } = useSWRConfig()
  const scope = `notices?offset=${page * 50}`
  const { data, error, isLoading, mutate } = useSWR([member.cacheKey, scope], () => communityRequest<{ rows: Notice[]; unread: number }>(member.role, scope), poll)

  async function mark(id: string) {
    setBusy(id); setMessage('')
    try { await communityRequest(member.role, 'notices', { id }); await mutate(); void revalidate(unreadKey(member.role)) }
    catch { setMessage('Could not mark this notice as read.') }
    finally { setBusy(null) }
  }

  return <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5" aria-labelledby="community-inbox">
    <h2 id="community-inbox" className="text-lg font-semibold">Community inbox</h2>
    <p className="text-sm text-muted-foreground">New top-level discussions appear here once they are published.{!!data?.unread && ` ${data.unread} unread.`}</p>
    {isLoading && <p role="status">Loading your inbox…</p>}
    {error && <p role="alert" className="text-destructive">{error.message}</p>}
    {message && <p role="alert" className="text-destructive">{message}</p>}
    {!error && data?.rows.length === 0 && <p className="text-sm text-muted-foreground">No notifications on this page.</p>}
    {!error && !!data?.rows.length && <ul className="divide-y divide-border">{data.rows.slice(0, 50).map(notice => <li key={notice.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="flex flex-col gap-1"><Link className="text-sm font-semibold underline underline-offset-4" href={`${communityPath(member.role)}?thread=${notice.thread_id}`}>{notice.title}</Link><time className="text-sm text-muted-foreground" dateTime={notice.created_at}>{date.format(new Date(notice.created_at))}</time></div>
      {!notice.read_at && <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => void mark(notice.id)} aria-label={`Mark community notification from ${date.format(new Date(notice.created_at))} as read`}>{busy === notice.id ? 'Saving…' : 'Mark as read'}</Button>}
    </li>)}</ul>}
    <CommunityPager page={page} hasMore={(data?.rows.length ?? 0) > 50 && page < 1000} setPage={setPage} />
  </section>
}
