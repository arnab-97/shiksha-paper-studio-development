'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Bell } from 'lucide-react'
import useSWR, { useSWRConfig } from 'swr'
import type { Member, Notice, Role } from '@/lib/community/types'
import { CommunityPager } from './moderation'
import { communityPath, communityRequest } from './request'

const poll = { refreshInterval: 30_000, shouldRetryOnError: false }
const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })
const unreadKey = (role: Role) => ['community-unread', role] as const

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

  return <section className="sc-card" aria-labelledby="community-inbox">
    <div className="sc-panel-head">
      <h2 id="community-inbox">Community inbox</h2>
      <p>Published discussions, comments, and replies for you appear here.{!!data?.unread && ` ${data.unread} unread.`}</p>
    </div>
    {isLoading && <p role="status" className="sc-muted">Loading your inbox…</p>}
    {error && <p role="alert" className="sc-error">{error.message}</p>}
    {message && <p role="alert" className="sc-error">{message}</p>}
    {!error && data?.rows.length === 0 && <div className="sc-empty"><h3>No notices yet</h3><p>Community notices will appear here when someone publishes a discussion, comment, or reply you are part of.</p></div>}
    {!error && !!data?.rows.length && <ul style={{ listStyle: 'none', margin: 0, padding: 0 }} className="sc-stack">
      {data.rows.slice(0, 50).map(notice => <li key={notice.id} className="sc-card" style={{ boxShadow: 'none', padding: 14 }}>
        <div className="sc-activity-top">
          <div className="sc-panel-head" style={{ gap: 4 }}>
            <Link className="sc-back" style={{ alignSelf: 'flex-start' }} href={`${communityPath(member.role)}?thread=${notice.thread_id}`}>{notice.title}</Link>
            <time className="sc-muted" dateTime={notice.created_at}>{date.format(new Date(notice.created_at))}</time>
          </div>
          {!notice.read_at && <button type="button" className="sc-btn sc-btn-outline sc-btn-sm" disabled={busy !== null} onClick={() => void mark(notice.id)} aria-label={`Mark community notification from ${date.format(new Date(notice.created_at))} as read`}>{busy === notice.id ? 'Saving…' : 'Mark as read'}</button>}
        </div>
      </li>)}
    </ul>}
    <CommunityPager page={page} hasMore={(data?.rows.length ?? 0) > 50 && page < 1000} setPage={setPage} />
  </section>
}
