'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Bell, BookOpenCheck, ChartNoAxesColumnIncreasing } from 'lucide-react'
import useSWR from 'swr'
import { registerStudentWorker, StudentInstallControl } from '../student-app-provider'

type Notice = { id: string; kind: 'exam' | 'result'; title: string; created_at: string; read_at: string | null }
type Inbox = { notices: Notice[]; deviceEnabled: boolean }
const endpoint = '/api/student/notifications'
const noticeDate = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' })

async function request(method = 'GET', body?: object) {
  const response = await fetch(endpoint, {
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
  const { data, error, isLoading, mutate } = useSWR<Inbox>([endpoint, studentId], () => request(), { refreshInterval: 30_000, shouldRetryOnError: false })
  const [permission, setPermission] = useState<NotificationPermission | 'checking' | 'unsupported'>('checking')
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState(false)
  const [marking, setMarking] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    const updatePermission = () => setPermission(window.isSecureContext && 'PushManager' in window && 'Notification' in window && 'serviceWorker' in navigator ? Notification.permission : 'unsupported')
    const refresh = (event: MessageEvent) => { if (event.data?.type === 'student-release') void mutate() }
    updatePermission()
    window.addEventListener('focus', updatePermission)
    navigator.serviceWorker?.addEventListener('message', refresh)
    return () => {
      window.removeEventListener('focus', updatePermission)
      navigator.serviceWorker?.removeEventListener('message', refresh)
    }
  }, [mutate])

  async function toggleDevice() {
    if (!data || busy) return
    setActionError('')
    setMessage('')
    setBusy(true)
    try {
      if (data.deviceEnabled) {
        await request('DELETE')
        if (permission !== 'unsupported') {
          const worker = await navigator.serviceWorker.getRegistration('/student/')
          await (await worker?.pushManager.getSubscription())?.unsubscribe()
          clearShownAlerts()
        }
        setMessage('Device alerts are off. Your inbox will still receive updates.')
      } else {
        if (permission === 'unsupported' || permission === 'checking') return
        const granted = await Notification.requestPermission()
        setPermission(granted)
        if (granted !== 'granted') {
          setMessage(granted === 'denied' ? 'Notifications are blocked by your browser settings.' : 'Notifications were not enabled.')
          return
        }
        const registration = await registerStudentWorker()
        const worker = registration.active ? registration : await navigator.serviceWorker.ready
        const { publicKey } = await request('POST', { action: 'prepare' })
        const previous = await worker.pushManager.getSubscription()
        if (previous) await previous.unsubscribe()
        const subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey })
        try { await request('POST', { action: 'enable', subscription: subscription.toJSON() }) }
        catch (cause) { await subscription.unsubscribe().catch(() => false); throw cause }
        setMessage('Device alerts are on for new exams and results.')
      }
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Could not update device alerts.') }
    finally { setBusy(false); void mutate() }
  }

  async function testAlertSound() {
    if (!data?.deviceEnabled || busy || testing || permission !== 'granted') return
    setActionError('')
    setMessage('')
    setTesting(true)
    try {
      const registration = await registerStudentWorker()
      const worker = registration.active ? registration : await navigator.serviceWorker.ready
      const options: NotificationOptions & { renotify: boolean } = {
        body: 'This is a sound check, not an exam or result release.',
        icon: '/student/app-icon-192.png',
        tag: 'student-alert-sound-test',
        renotify: true,
        silent: false,
        data: { path: '/student/notifications' },
      }
      await worker.showNotification('Study Desk test alert', options)
      setMessage('Test alert sent. If you didn’t hear it, check your device’s notification sound and Do Not Disturb settings.')
    } catch {
      setActionError('Could not show a test alert. Open Study Desk directly in your browser or installed app and check that notifications are allowed.')
    } finally {
      setTesting(false)
    }
  }

  async function markRead(id: string) {
    setActionError('')
    setMarking(id)
    try { await request('PATCH', { id }); await mutate() }
    catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Could not mark this notification as read.') }
    finally { setMarking(null) }
  }

  return <div className="flex flex-col gap-5">
    <section className="profile-card" aria-labelledby="device-alerts-heading">
      <div className="flex flex-col items-start gap-3 p-5 sm:p-6">
        <h2 id="device-alerts-heading" className="text-lg font-semibold">Device alerts</h2>
        <p className="text-sm text-[color:var(--sp-muted)]">Get a browser alert when an exam or result is released, even when Study Desk is closed. Enable alerts on each device; sound follows that device&apos;s notification settings.</p>
        {permission === 'unsupported' && <p className="text-sm text-[color:var(--sp-muted)]">This browser does not support alerts here. On iPhone or iPad, install Study Desk from Safari first.</p>}
        {permission === 'denied' && <p className="text-sm text-[color:var(--sp-muted)]">Alerts are blocked. To enable them, allow notifications in your browser settings.</p>}
        {(data?.deviceEnabled || permission === 'default' || permission === 'granted') && <button type="button" className="portal-button" disabled={!data || busy || testing} onClick={() => void toggleDevice()}><Bell size={17} aria-hidden="true" /> {busy ? 'Updating device alerts…' : data?.deviceEnabled ? 'Turn off device alerts' : 'Enable device alerts'}</button>}
        {data?.deviceEnabled && permission === 'granted' && <button type="button" className="portal-button portal-button-secondary" disabled={busy || testing} onClick={() => void testAlertSound()}>{testing ? 'Sending test alert…' : 'Test alert sound'}</button>}
        <StudentInstallControl />
        <p role="status" className="text-sm text-[color:var(--sp-muted)]">{message}</p>
        {actionError && <p role="alert" className="form-error">{actionError}</p>}
      </div>
    </section>
    <section className="profile-card" aria-labelledby="release-inbox-heading">
      <div className="flex flex-col gap-3 p-5 sm:p-6">
        <h2 id="release-inbox-heading" className="text-lg font-semibold">Release inbox</h2>
        {isLoading && <p role="status" className="text-sm text-[color:var(--sp-muted)]">Loading notifications…</p>}
        {error && <div className="flex flex-wrap items-center gap-3"><p role="alert" className="form-error">Notifications couldn&apos;t be loaded.</p><button type="button" className="portal-button portal-button-secondary" onClick={() => void mutate()}>Try again</button></div>}
        {!isLoading && !error && !data?.notices.length && <p className="text-sm text-[color:var(--sp-muted)]">No notifications yet. New exam and result releases will appear here.</p>}
        {!!data?.notices.length && <ul className="divide-y divide-border">
          {data.notices.map(notice => {
            const result = notice.kind === 'result'
            return <li key={notice.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
              <div className="flex min-w-0 grow basis-44 items-start gap-3">
                {result ? <ChartNoAxesColumnIncreasing size={19} aria-hidden="true" /> : <BookOpenCheck size={19} aria-hidden="true" />}
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="text-sm text-[color:var(--sp-muted)]">{result ? 'Result released' : 'Exam released'}{!notice.read_at && <strong> · New</strong>}</p>
                  <Link className="wrap-break-word font-semibold underline underline-offset-4" href={result ? '/student/results' : '/student/assessments'}>{notice.title}</Link>
                  <time className="text-sm text-[color:var(--sp-muted)]" dateTime={notice.created_at}>{noticeDate.format(new Date(notice.created_at))}</time>
                </div>
              </div>
              {!notice.read_at && <button className="portal-button portal-button-secondary" type="button" disabled={marking !== null} onClick={() => void markRead(notice.id)} aria-label={`Mark ${result ? 'result' : 'exam'} notification for ${notice.title} as read`}>{marking === notice.id ? 'Saving…' : 'Mark as read'}</button>}
            </li>
          })}
        </ul>}
      </div>
    </section>
  </div>
}
