'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { Download } from 'lucide-react'
import { MotionProvider } from './motion-provider'
import { StudentPersistentNavigation } from './persistent-navigation'
import { QuickCommandBar } from './quick-command-bar'
import { StudentRewardCelebration } from './reward-celebration'

const AmbientField = dynamic(() => import('./ambient-field').then(module => module.AmbientField), { ssr: false, loading: () => null })

type InstallPrompt = Event & { prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }> }
const StudentAppContext = createContext<{ installed: boolean; installPrompt: InstallPrompt | null }>({ installed: false, installPrompt: null })

export async function registerStudentWorker() {
  if (!window.isSecureContext || !('serviceWorker' in navigator)) throw new Error('Service workers are unavailable')
  // Root scope lets the worker cache /_next/static build assets for faster repeat opens.
  const registration = await navigator.serviceWorker.register('/student/sw.js', { scope: '/', updateViaCache: 'none' })
  // Older installs registered the same worker with the narrower /student/ scope; retire that duplicate.
  const registrations = await navigator.serviceWorker.getRegistrations().catch(() => [])
  await Promise.all(registrations.map(async other => {
    if (other.scope === registration.scope) return
    const worker = other.active ?? other.waiting ?? other.installing
    if (!worker?.scriptURL.endsWith('/student/sw.js')) return
    await other.unregister().catch(() => false)
  }))
  return registration
}

export function StudentAppProvider({ children }: { children: ReactNode }) {
  const [installed, setInstalled] = useState(false)
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null)
  useEffect(() => {
    const display = matchMedia('(display-mode: standalone)')
    const updateMode = () => setInstalled(display.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true)
    const promptReady = (event: Event) => { event.preventDefault(); setInstallPrompt(event as InstallPrompt) }
    const appInstalled = () => { setInstalled(true); setInstallPrompt(null) }
    updateMode()
    display.addEventListener('change', updateMode)
    window.addEventListener('beforeinstallprompt', promptReady)
    window.addEventListener('appinstalled', appInstalled)
    void registerStudentWorker().then(async registration => {
      if (location.pathname !== '/student/login' || new URLSearchParams(location.search).get('signedOut') !== '1') return
      const subscription = await registration.pushManager?.getSubscription()
      await subscription?.unsubscribe().catch(() => false)
      const shown = await registration.getNotifications()
      shown.forEach(notification => notification.close())
    }).catch(() => undefined)
    return () => {
      display.removeEventListener('change', updateMode)
      window.removeEventListener('beforeinstallprompt', promptReady)
      window.removeEventListener('appinstalled', appInstalled)
    }
  }, [])
  return <StudentAppContext.Provider value={{ installed, installPrompt }}>
    <div className="student-surface student-shell-root font-sans">
      <AmbientField />
      <StudentPersistentNavigation />
      <QuickCommandBar />
      <StudentRewardCelebration />
      <MotionProvider><div className="student-route-content">{children}</div></MotionProvider>
    </div>
  </StudentAppContext.Provider>
}

export function StudentInstallControl() {
  const { installed, installPrompt } = useContext(StudentAppContext)
  const [showHelp, setShowHelp] = useState(false)
  const [usedPrompt, setUsedPrompt] = useState<InstallPrompt | null>(null)
  if (installed) return null

  async function install() {
    if (!installPrompt || installPrompt === usedPrompt) { setShowHelp(open => !open); return }
    setUsedPrompt(installPrompt)
    try {
      const { outcome } = await installPrompt.prompt()
      setShowHelp(outcome !== 'accepted')
    } catch { setShowHelp(true) }
  }

  return <div className="flex flex-col gap-2">
    <button type="button" className="portal-button portal-button-secondary self-start" onClick={() => void install()} aria-expanded={showHelp}>
      <Download size={17} aria-hidden="true" /> Install Study Desk
    </button>
    {installPrompt && !showHelp && <button type="button" className="self-start text-sm underline underline-offset-4" onClick={() => setShowHelp(true)}>Show installation instructions</button>}
    {showHelp && <div className="flex flex-col gap-2 text-sm" role="status">
      <p><strong>iPhone or iPad:</strong> Open in Safari, tap Share, then Add to Home Screen.</p>
      <p><strong>Android:</strong> Open the Chrome menu and choose Install app or Add to Home screen.</p>
      <p><strong>Desktop:</strong> Look for Install in Chrome or Edge, or use File → Add to Dock in Safari.</p>
      <p>Open the portal directly in your browser if you’re in a preview. Use your usual school login on each device.</p>
    </div>}
  </div>
}
