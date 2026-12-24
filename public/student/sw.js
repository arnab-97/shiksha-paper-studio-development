const desk = '/student/assessments'
const results = '/student/results'
const inbox = '/student/notifications'
const icon = '/student/app-icon-192.png'
const STATIC_CACHE = 'study-desk-static-v4'
const STATIC_PREFIXES = ['/_next/static/']
const STATIC_FILES = ['/student/app-icon-192.png', '/student/app-icon-512.png', '/icon.svg']
const STATIC_PATTERN = /\.(?:js|css|woff2?|ttf|otf|png|jpe?g|webp|svg|ico)$/i

function isStudentPath(pathname) {
  return pathname === '/student' || pathname.startsWith('/student/')
}

function isCacheableStatic(url) {
  if (url.pathname.includes('hot-update') || url.pathname.startsWith('/_next/static/development/')) return false
  return STATIC_PREFIXES.some(prefix => url.pathname.startsWith(prefix))
    || STATIC_FILES.includes(url.pathname)
    || (STATIC_PATTERN.test(url.pathname) && !isStudentPath(url.pathname))
}

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', event => event.waitUntil((async () => {
  const keys = await caches.keys()
  await Promise.all(keys.filter(key => key.startsWith('study-desk-') && key !== STATIC_CACHE).map(key => caches.delete(key)))
  await self.clients.claim()
})()))

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // Authentication, API responses, and redirects are never cached or handled here.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return

  if (request.mode === 'navigate') {
    if (!isStudentPath(url.pathname)) return
    // Always ask the server so the session cookie is checked before any redirect.
    event.respondWith(fetch(request, { cache: 'no-store', credentials: 'same-origin' }).catch(() => new Response(
      '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Study Desk is offline</title><body style="background:#161a24;color:#fff;font:1rem/1.5 system-ui;max-width:32rem;margin:5rem auto;padding:1.25rem"><h1>Study Desk is offline</h1><p>Reconnect to open your Study Desk. Exams and results aren’t stored on this device.</p><a style="color:#b9d2ff" href="/student/assessments">Try again</a></body></html>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
    )))
    return
  }

  if (!isCacheableStatic(url)) return
  // Cache-first for immutable build assets and icons so repeat opens feel instant.
  event.respondWith((async () => {
    const cache = await caches.open(STATIC_CACHE)
    const cached = await cache.match(request)
    if (cached) return cached
    try {
      const response = await fetch(request)
      // Only store immutable build assets. Development chunks and anything else
      // that must stay fresh are passed through without being cached.
      const cacheControl = response?.headers.get('cache-control') ?? ''
      if (response && response.ok && response.type === 'basic' && /immutable|max-age=\d{6,}/i.test(cacheControl)) {
        cache.put(request, response.clone()).catch(() => undefined)
      }
      return response
    } catch {
      const fallback = await caches.match(request)
      return fallback || Response.error()
    }
  })())
})

self.addEventListener('push', event => {
  let data
  try { data = event.data?.json() } catch { return }
  if (!data || !['exam', 'result'].includes(data.kind) || !/^[a-f0-9-]{36}$/.test(data.id)) return
  const isResult = data.kind === 'result'
  event.waitUntil(Promise.all([
    self.registration.showNotification(isResult ? 'Exam result released' : 'New exam released', {
      body: isResult ? 'Open Study Desk to see your result.' : 'Open Study Desk to see your assigned exam.',
      icon,
      tag: data.id,
      data: { path: isResult ? results : desk },
    }),
    self.clients.matchAll({ type: 'window' }).then(windows => windows.forEach(client => client.postMessage({ type: 'student-release' }))).catch(() => {}),
  ]))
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
