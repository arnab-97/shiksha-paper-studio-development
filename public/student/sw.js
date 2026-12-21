const desk = '/student/assessments'
const results = '/student/results'
const inbox = '/student/notifications'
const icon = '/student/app-icon-192.png'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate' || event.request.method !== 'GET') return
  // Never store student pages, exam content, or authenticated responses.
  event.respondWith(fetch(event.request, { cache: 'no-store' }).catch(() => new Response(
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Study Desk is offline</title><body style="background:#161a24;color:#fff;font:1rem/1.5 system-ui;max-width:32rem;margin:5rem auto;padding:1.25rem"><h1>Study Desk is offline</h1><p>Reconnect to open your Study Desk. Exams and results aren’t stored on this device.</p><a style="color:#b9d2ff" href="/student/assessments">Try again</a></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  )))
})

function requestForegroundChime(client) {
  return new Promise(resolve => {
    const { port1, port2 } = new MessageChannel()
    const replyWindowMs = 350
    const timer = setTimeout(() => finish(false), replyWindowMs)
    function finish(played) {
      clearTimeout(timer)
      port1.close()
      resolve(played)
    }
    port1.onmessage = event => finish(event.data === true)
    try {
      client.postMessage({ type: 'student-release-chime', expiresAt: Date.now() + replyWindowMs }, [port2])
    } catch {
      port2.close()
      finish(false)
    }
  })
}

self.addEventListener('push', event => {
  let data
  try { data = event.data?.json() } catch { return }
  if (!data || !['exam', 'result'].includes(data.kind) || !/^[a-f0-9-]{36}$/.test(data.id)) return
  const isResult = data.kind === 'result'
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window' }).catch(() => [])
    const foreground = windows.find(client => client.focused && client.visibilityState === 'visible' && new URL(client.url).pathname !== '/student/login')
    // Only silence the native alert after the active tab has scheduled the chime.
    const playedChime = foreground ? await requestForegroundChime(foreground).catch(() => false) : false
    await Promise.all([
      self.registration.showNotification(isResult ? 'Exam result released' : 'New exam released', {
        body: isResult ? 'Open Study Desk to see your result.' : 'Open Study Desk to see your assigned exam.',
        icon,
        tag: data.id,
        silent: playedChime,
        data: { path: isResult ? results : desk },
      }),
      Promise.resolve().then(() => windows.forEach(client => client.postMessage({ type: 'student-release' }))),
    ])
  })())
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const destination = event.notification.data?.path
  const path = destination === results || destination === inbox ? destination : desk
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const exact = windows.find(client => new URL(client.url).pathname === path)
    if (exact) return exact.focus()
    return self.clients.openWindow(path)
  })())
})

self.addEventListener('message', event => {
  if (event.data?.type === 'clear-student-notifications') {
    event.waitUntil(self.registration.getNotifications().then(notifications => notifications.forEach(notification => notification.close())))
  }
})
