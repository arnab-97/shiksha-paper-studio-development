'use client'

import { useEffect, useState } from 'react'
import { Bell, X } from 'lucide-react'
import { registerStudentWorker } from '../student-app-provider'

export async function enableStudentDeviceAlerts() {
  const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
  if (permission !== 'granted') return permission
  const registration = await registerStudentWorker()
  const worker = registration.active ? registration : await navigator.serviceWorker.ready
  async function update(body: object) {
    const result = await fetch('/api/student/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (!result.ok) throw new Error('Device alerts could not be set up. Please try again.')
    return result.json()
  }
  const { publicKey } = await update({ action: 'prepare' })
  if (typeof publicKey !== 'string' || !/^[A-Za-z0-9_-]{87}$/.test(publicKey)) throw new Error('Device alert setup is temporarily unavailable.')
  const key = Uint8Array.from(atob(publicKey.replaceAll('-', '+').replaceAll('_', '/') + '='), char => char.charCodeAt(0))
  let subscription = await worker.pushManager.getSubscription()
  const previous = subscription?.options.applicationServerKey
  if (subscription && (!previous || previous.byteLength !== key.byteLength || !new Uint8Array(previous).every((value, index) => value === key[index]))) {
    await subscription.unsubscribe()
    subscription = null
  }
  subscription ??= await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  await update({ action: 'enable', subscription: subscription.toJSON() })
  return permission
}

export function StudentDeviceInvite({ onEnabled }: { onEnabled?: () => void }) {
  const [mode, setMode] = useState<'hidden' | 'available' | 'install'>('hidden')
  const [dismissed, setDismissed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!window.isSecureContext) return
    const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone
    const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    if (appleMobile && !standalone) { setMode('install'); return }
    if ('Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator && Notification.permission === 'default') setMode('available')
  }, [])

  if (dismissed || mode === 'hidden') return null
  return <section className="desk-device-invite" aria-label="Get device alerts">
    <Bell size={19} aria-hidden="true" />
    <div><strong>Get updates on this device</strong><p>{mode === 'install' ? 'In Safari, tap Share → Add to Home Screen. Open the installed app to enable alerts.' : 'Get exam releases and teacher reminders even when Study Desk is closed.'}</p>
      {mode === 'available' && <button type="button" className="portal-button portal-button-secondary" disabled={busy} onClick={async () => {
        setBusy(true)
        setMessage('')
        try {
          const permission = await enableStudentDeviceAlerts()
          if (permission === 'granted') { setDismissed(true); onEnabled?.() }
          else setMessage(permission === 'denied' ? 'Allow alerts in your browser settings to continue.' : 'Device alerts were not enabled.')
        } catch (error) { setMessage(error instanceof Error ? error.message : 'Device alerts could not be enabled.') }
        finally { setBusy(false) }
      }}>{busy ? 'Enabling…' : 'Enable device alerts'}</button>}
      {message && <p role="status">{message}</p>}
    </div>
    <button type="button" aria-label="Dismiss device alert suggestion" className="desk-invite-dismiss" onClick={() => setDismissed(true)}><X size={17} aria-hidden="true" /></button>
  </section>
}
