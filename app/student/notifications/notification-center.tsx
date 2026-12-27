'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Bell } from 'lucide-react'
import useSWR, { useSWRConfig } from 'swr'
import { NotificationSoundControl } from './notification-chime'
import { registerStudentWorker, StudentInstallControl } from '../student-app-provider'
import { applyRead, FeedList, fetchInbox, FilterPills, inboxEndpoint, summaryKey, useFilteredFeed, type FeedFilter, type FeedItem, type InboxData } from './notification-feed'

async function request(method = 'GET', body?: object) {
  const response = await fetch(inboxEndpoint, {
    method, cache: 'no-store',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Could not update notifications.')
  return result
}

function clearShownAlerts() {
  navigator.serviceWorker?.controller?.postMessage({ type: 'clear-student-notifications' })
}

export function NotificationCenter({ studentId }: { studentId: string }) {
  const { mutate: globalMutate } = useSWRConfig()
  const { data, error, isLoading, mutate } = useSWR<InboxData>(['student-inbox', studentId], fetchInbox, { refreshInterval: 30_000, shouldRetryOnError: false })
  const [filter, setFilter] = useState<FeedFilter>('all')
  const [permission, setPermission] = useState<NotificationPermission | 'checking' | 'unsupported'>('checking')
  const [subscribed, setSubscribed] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const [feedError, setFeedError] = useState('')
  const { items, filtered } = useFilteredFeed(data, filter)

  useEffect(() => {
    const updatePermission = () => {
      const supported = window.isSecureContext && 'PushManager' in window && 'Notification' in window && 'serviceWorker' in navigator
      setPermission(supported ? Notification.permission : 'unsupported')
      if (supported) void navigator.serviceWorker.getRegistration('/student/notifications').then(async registration => {
        setSubscribed(Boolean(await registration?.pushManager.getSubscription()))
      }).catch(() => setSubscribed(false))
    }
    const refresh = (event: MessageEvent) => { if (event.data?.type === 'student-release') { void mutate(); void globalMutate(summaryKey) } }
    const refreshOnReturn = () => { if (document.visibilityState === 'visible') void mutate() }
    updatePermission()
    window.addEventListener('focus', updatePermission)
    document.addEventListener('visibilitychange', refreshOnReturn)
    navigator.serviceWorker?.addEventListener('message', refresh)
    return () => {
      window.removeEventListener('focus', updatePermission)
      document.removeEventListener('visibilitychange', refreshOnReturn)
      navigator.serviceWorker?.removeEventListener('message', refresh)
    }
  }, [mutate, globalMutate])

  const active = Boolean(data?.deviceEnabled && subscribed && permission === 'granted')

  async function toggleDevice() {
    if (!data || busy) return
    setActionError('')
    setMessage('')
    setBusy(true)
    try {
      if (active || (data.deviceEnabled && permission === 'denied')) {
        await request('DELETE')
        if (permission !== 'unsupported') {
          const worker = await navigator.serviceWorker.getRegistration('/student/')
          await (await worker?.pushManager.getSubscription())?.unsubscribe()
          clearShownAlerts()
        }
        setSubscribed(false)
        setMessage('Device alerts are off. Your inbox will still receive updates.')
      } else {
        if (permission === 'unsupported' || permission === 'checking') return
        const granted = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
        setPermission(granted)
        if (granted !== 'granted') {
          setMessage(granted === 'denied' ? 'Notifications are blocked by your browser settings.' : 'Notifications were not enabled.')
          return
        }
        const registration = await registerStudentWorker()
        const worker = registration.active ? registration : await navigator.serviceWorker.ready
        const { publicKey } = await request('POST', { action: 'prepare' })
        if (typeof publicKey !== 'string' || !/^[A-Za-z0-9_-]{87}$/.test(publicKey)) throw new Error('Device alert setup is temporarily unavailable.')
        const keyBytes = Uint8Array.from(atob(publicKey.replaceAll('-', '+').replaceAll('_', '/') + '='), char => char.charCodeAt(0))
        let subscription = await worker.pushManager.getSubscription()
        const currentKey = subscription?.options.applicationServerKey
        if (subscription && (!currentKey || currentKey.byteLength !== keyBytes.byteLength || !new Uint8Array(currentKey).every((value, index) => value === keyBytes[index]))) {
          await subscription.unsubscribe()
          subscription = null
        }
        subscription ??= await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes })
        await request('POST', { action: 'enable', subscription: subscription.toJSON() })
        setSubscribed(true)
        setMessage('Device alerts are on for new exams and results.')
      }
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Could not update device alerts.') }
    finally { setBusy(false); void mutate() }
  }

  const markRead = useCallback(async (batch: FeedItem[]) => {
    if (!batch.length) return
    const readAt = new Date().toISOString()
    void mutate(previous => previous ? applyRead(previous, batch, readAt) : previous, { revalidate: false })
    setFeedError('')
    try {
      const response = await fetch(inboxEndpoint, { method: 'PATCH', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'read', items: batch.map(item => ({ source: item.source, id: item.id })) }) })
      if (!response.ok) throw new Error('Some notifications could not be marked as read.')
    } catch (cause) {
      setFeedError(cause instanceof Error ? cause.message : 'Some notifications could not be marked as read.')
    } finally {
      void mutate()
      void globalMutate(summaryKey)
    }
  }, [mutate, globalMutate])

  const counts = useMemo<Partial<Record<FeedFilter, number>>>(() => ({
    exams: items.filter(item => item.category === 'exams' && !item.read).length,
    storybooks: items.filter(item => item.category === 'storybooks' && !item.read).length,
    syllabus: items.filter(item => item.category === 'syllabus' && !item.read).length,
  }), [items])

  return <div className="flex flex-col gap-5">
    <section className="profile-card ntf-center-card" aria-labelledby="all-notifications-heading">
      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="ntf-center-head">
          <div>
            <h2 id="all-notifications-heading" className="text-lg font-semibold">Your notifications</h2>
            <p className="text-sm text-[color:var(--sp-muted)]">Exam and result releases, published storybooks, daily syllabus facts and missed-exam alerts. Items mark themselves as read as you view them, and the bell clears automatically.</p>
          </div>
        </div>
        <FilterPills value={filter} onChange={setFilter} counts={counts} />
        {isLoading && <p role="status" className="text-sm text-[color:var(--sp-muted)]">Loading notifications…</p>}
        {error && !isLoading && <div className="flex flex-wrap items-center gap-3"><p role="alert" className="form-error">Notifications couldn&apos;t be loaded.</p><button type="button" className="portal-button portal-button-secondary" onClick={() => void mutate()}>Try again</button></div>}
        {data?.portalUnavailable && <p role="alert" className="form-error">Some study notifications couldn&apos;t be loaded.</p>}
        {data?.communityUnavailable && <p role="alert" className="form-error">Study Circle notices couldn&apos;t be loaded.</p>}
        {feedError && <p role="alert" className="form-error">{feedError}</p>}
        {!isLoading && !error && <FeedList items={filtered} markRead={markRead} emptyText={filter === 'all' ? 'No notifications yet. New exam, storybook and syllabus updates will appear here.' : 'No notifications in this category yet.'} />}
      </div>
    </section>
    <section className="profile-card" aria-labelledby="device-alerts-heading">
      <div className="flex flex-col items-start gap-3 p-5 sm:p-6">
        <h2 id="device-alerts-heading" className="text-lg font-semibold">Device alerts</h2>
        <p className="text-sm text-[color:var(--sp-muted)]">Get a browser alert when an exam or result is released. After you interact with Study Desk, new alerts can play its chime while the tab is active. Background alerts use your device&apos;s notification sound.</p>
        {permission === 'unsupported' && <p className="text-sm text-[color:var(--sp-muted)]">This browser does not support alerts here. On iPhone or iPad, install Study Desk from Safari first.</p>}
        {permission === 'denied' && <p className="text-sm text-[color:var(--sp-muted)]">Alerts are blocked. To enable them, allow notifications in your browser settings.</p>}
        {permission !== 'checking' && permission !== 'unsupported' && permission !== 'denied' && data && <p className="text-sm" role="status">{active ? 'Enabled on this device' : data.deviceEnabled && subscribed === false ? 'Not connected on this device' : 'Off on this device'}</p>}
        {(permission === 'default' || permission === 'granted' || (permission === 'denied' && data?.deviceEnabled)) && <button type="button" className="portal-button" disabled={!data || busy || (permission === 'granted' && subscribed === null)} onClick={() => void toggleDevice()}><Bell size={17} aria-hidden="true" /> {busy ? 'Updating device alerts…' : active || permission === 'denied' ? 'Turn off device alerts' : data?.deviceEnabled ? 'Reconnect device alerts' : 'Enable device alerts'}</button>}
        <NotificationSoundControl />
        <StudentInstallControl />
        <p role="status" className="text-sm text-[color:var(--sp-muted)]">{message}</p>
        {actionError && <p role="alert" className="form-error">{actionError}</p>}
      </div>
    </section>
  </div>
}
