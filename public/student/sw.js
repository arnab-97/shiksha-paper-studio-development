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

const portalKinds = ['storybook_published', 'daily_syllabus_fact', 'missed_exam_alert']

self.addEventListener('push', event => {
  let data
  try { data = event.data?.json() } catch { return }
  if (!data || !noticeId.test(data.id)) return

  let title
  let body
  let path = inbox
  if (data.kind === 'exam' || data.kind === 'result') {
    const isResult = data.kind === 'result'
    title = isResult ? 'Exam result released' : 'New exam released'
    body = isResult ? 'Open Study Desk to see your result.' : 'Open Study Desk to see your assigned exam.'
    path = isResult ? results : desk
  } else if (data.kind === 'portal' && portalKinds.includes(data.portalKind)) {
    title = data.portalKind === 'storybook_published' ? 'New storybook in the School Library'
      : data.portalKind === 'daily_syllabus_fact' ? 'A new daily study fact is ready'
        : 'A note from your teacher'
    body = data.portalKind === 'missed_exam_alert' ? 'Open Study Desk to read your teacher’s note.' : 'Open Study Desk for the update.'
    path = data.portalKind === 'daily_syllabus_fact' ? `${desk}#daily-fact` : data.portalKind === 'storybook_published' ? '/student/storybooks' : inbox
  } else if (data.kind === 'community' && noticeId.test(data.threadId) && [0, 1, 2].includes(data.depth)) {
    title = data.depth === 1 ? 'New comment in Study Circle' : data.depth === 2 ? 'New reply in Study Circle' : 'New Study Circle discussion'
    body = 'Open Study Circle to read the approved discussion.'
    path = `/student/community?thread=${data.threadId}`
  } else return

  if (typeof data.url === 'string') path = safeStudentPath(data.url, path)

  event.waitUntil(Promise.all([
    self.registration.showNotification(title, {
      body,
      icon,
      badge: icon,
      silent: false,
      renotify: true,
      timestamp: Number.isFinite(data.timestamp) ? data.timestamp : Date.now(),
      tag: data.id,
      data: { id: data.id, kind: data.kind, portalKind: data.portalKind, threadId: data.threadId, url: path },
    }),
    pingStudentWindows(),
  ]))
})

const noticeId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i

async function studentWindows() {
  return (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(client => {
    const url = new URL(client.url)
    return url.origin === self.location.origin && isStudentPath(url.pathname)
  })
}

async function pingStudentWindows() {
  try { (await studentWindows()).forEach(client => client.postMessage({ type: 'student-notification' })) } catch {}
}

function safeStudentPath(value, fallback = inbox) {
  try {
    const destination = new URL(value || fallback, self.location.origin)
    if (destination.origin !== self.location.origin || !destination.pathname.startsWith('/student/')) return fallback
    return `${destination.pathname}${destination.search}${destination.hash}`
  } catch { return fallback }
}

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const data = event.notification.data ?? {}
  const { id, kind, portalKind, threadId } = data
  event.waitUntil((async () => {
    let path = safeStudentPath(data.url ?? data.path)
    try {
      if (noticeId.test(id) && (kind === 'exam' || kind === 'result')) {
        const response = await fetch('/api/student/notifications', {
          method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, kind: 'release' }), signal: AbortSignal.timeout(3000),
        })
        const href = response.ok ? (await response.json()).href : null
        if (typeof href === 'string') path = safeStudentPath(href)
        else if (response.status === 404) path = inbox
      } else if (noticeId.test(id) && kind === 'portal' && portalKinds.includes(portalKind)) {
        const response = await fetch('/api/student/notifications', {
          method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, kind: 'portal' }), signal: AbortSignal.timeout(3000),
        })
        const href = response.ok ? (await response.json()).href : null
        path = typeof href === 'string' ? safeStudentPath(href) : inbox
      } else if (noticeId.test(id) && kind === 'community' && noticeId.test(threadId)) {
        const response = await fetch('/api/student/notifications', {
          method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, kind: 'community' }), signal: AbortSignal.timeout(3000),
        })
        path = response.ok ? `/student/community?thread=${threadId}` : inbox
      }
    } catch { path = inbox }

    const destination = new URL(safeStudentPath(path), self.location.origin)
    const windows = await studentWindows()
    windows.forEach(client => client.postMessage({ type: 'student-notification' }))
    const exact = windows.find(client => client.url === destination.href)
    if (exact) return exact.focus()
    const existing = windows.find(client => !/^\/student\/assessments\//.test(new URL(client.url).pathname))
    if (existing) {
      try { const navigated = await existing.navigate(destination.href); if (navigated) return navigated.focus() } catch {}
    }
    return self.clients.openWindow(destination.href)
  })())
})

self.addEventListener('message', event => {
  if (event.data?.type === 'clear-student-notifications') {
    event.waitUntil(self.registration.getNotifications().then(notifications => notifications.forEach(notification => notification.close())))
  }
})
