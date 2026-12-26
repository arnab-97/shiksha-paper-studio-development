'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Bell, X } from 'lucide-react'
import useSWR, { useSWRConfig } from 'swr'
import { applyRead, FeedList, fetchInbox, FilterPills, inboxEndpoint, summaryKey, useFilteredFeed, useNotificationSummary, type FeedFilter, type FeedItem, type InboxData } from './notification-feed'

export function PortalNotificationBell({ current = false }: { current?: boolean }) {
  const [open, setOpen] = useState(false)
  const { data, mutate } = useNotificationSummary()
  const unread = data?.unread ?? 0
  const label = `Notifications${unread ? `, ${unread} unread` : ''}`
  return <>
    <button type="button" className="field-notifications-link ntf-bell relative" onClick={() => setOpen(true)} aria-label={label} aria-haspopup="dialog" aria-expanded={open} aria-current={current ? 'page' : undefined} title={label}>
      <Bell size={19} aria-hidden="true" />
      {unread > 0 && <span aria-hidden="true" className="ntf-badge">{unread > 99 ? '99+' : unread}</span>}
    </button>
    {open && <NotificationDrawer onClose={() => { setOpen(false); void mutate() }} />}
  </>
}

function NotificationDrawer({ onClose }: { onClose: () => void }) {
  const [filter, setFilter] = useState<FeedFilter>('all')
  const [message, setMessage] = useState('')
  const closeRef = useRef<HTMLButtonElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const { mutate: globalMutate } = useSWRConfig()
  const { data, error, isLoading, mutate } = useSWR<InboxData>(['student-inbox'], fetchInbox, { refreshInterval: 30_000, shouldRetryOnError: false })
  const { items, filtered } = useFilteredFeed(data, filter)

  useEffect(() => {
    closeRef.current?.focus()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const markRead = useCallback(async (batch: FeedItem[]) => {
    if (!batch.length) return
    const readAt = new Date().toISOString()
    void mutate(previous => previous ? applyRead(previous, batch, readAt) : previous, { revalidate: false })
    setMessage('')
    try {
      const response = await fetch(inboxEndpoint, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'read', items: batch.map(item => ({ source: item.source, id: item.id })) }) })
      if (!response.ok) throw new Error('Some notifications could not be marked as read.')
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Some notifications could not be marked as read.')
    } finally {
      void mutate()
      void globalMutate(summaryKey)
    }
  }, [mutate, globalMutate])

  const counts = useMemo<Partial<Record<FeedFilter, number>>>(() => ({
    exams: items.filter(item => item.category === 'exams' && !item.read).length,
    storybooks: items.filter(item => item.category === 'storybooks' && !item.read).length,
    syllabus: items.filter(item => item.category === 'syllabus' && !item.read).length,
    rewards: items.filter(item => item.category === 'rewards' && !item.read).length,
  }), [items])

  return <div className="ntf-layer">
    <button type="button" className="ntf-backdrop" aria-label="Close notifications" tabIndex={-1} onClick={onClose} />
    <aside className="ntf-drawer" role="dialog" aria-modal="true" aria-labelledby="notification-drawer-title">
      <header className="ntf-drawer-head">
        <div>
          <p className="ntf-kicker">Study Desk</p>
          <h2 id="notification-drawer-title">Notifications</h2>
        </div>
        <button ref={closeRef} type="button" className="ntf-close" onClick={onClose} aria-label="Close notifications"><X size={19} aria-hidden="true" /></button>
      </header>
      <div className="ntf-drawer-filters">
        <FilterPills value={filter} onChange={setFilter} counts={counts} />
        <p className="ntf-autonote">Notifications mark themselves as read as you see them.</p>
      </div>
      <div ref={scrollRef} className="ntf-drawer-scroll">
        {isLoading && <p role="status" className="ntf-state">Loading notifications…</p>}
        {error && !isLoading && <div className="ntf-state"><p role="alert" className="form-error">Notifications couldn&apos;t be loaded.</p><button type="button" className="portal-button portal-button-secondary" onClick={() => void mutate()}>Try again</button></div>}
        {data?.portalUnavailable && <p role="alert" className="form-error ntf-inline-error">Some study notifications couldn&apos;t be loaded.</p>}
        {data?.communityUnavailable && <p role="alert" className="form-error ntf-inline-error">Study Circle notices couldn&apos;t be loaded.</p>}
        {message && <p role="alert" className="form-error ntf-inline-error">{message}</p>}
        {!isLoading && !error && <FeedList items={filtered} markRead={markRead} scrollRoot={scrollRef} compact emptyText={filter === 'all' ? 'You’re all caught up. New exam, storybook and syllabus updates will appear here.' : 'No notifications in this category yet.'} />}
      </div>
      <footer className="ntf-drawer-foot">
        <Link className="portal-button portal-button-secondary" href="/student/notifications" onClick={onClose}>Open notification centre</Link>
      </footer>
    </aside>
  </div>
}
