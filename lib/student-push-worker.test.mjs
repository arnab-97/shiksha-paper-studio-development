import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('../public/student/sw.js', import.meta.url), 'utf8')
const origin = 'https://shiksha.studio'
const id = '11111111-1111-4111-8111-111111111111'
const thread = '22222222-2222-4222-8222-222222222222'

function worker({ windows = [], href = '/student/results', responseOk = true } = {}) {
  const handlers = new Map()
  const notifications = []
  const opened = []
  const self = {
    location: { origin },
    addEventListener: (type, handler) => handlers.set(type, handler),
    registration: { async showNotification(title, options) { notifications.push({ title, ...options }) } },
    clients: { async matchAll() { return windows }, async openWindow(url) { opened.push(url) } },
  }
  runInNewContext(source, { self, URL, AbortSignal, fetch: async () => ({ ok: responseOk, status: responseOk ? 200 : 404, json: async () => ({ href }) }) })
  function dispatch(type, event) {
    let work
    handlers.get(type)({ ...event, waitUntil: promise => { work = promise } })
    return work
  }
  const push = payload => dispatch('push', { data: { json: () => payload } })
  const click = data => dispatch('notificationclick', { notification: { data, close() {} } })
  return { push, click, notifications, opened }
}

test('student push variants request native sound and include safe click data', async () => {
  const { push, notifications } = worker()
  const payloads = [{ kind: 'exam' }, { kind: 'result' },
    ...['storybook_published', 'daily_syllabus_fact', 'missed_exam_alert'].map(portalKind => ({ kind: 'portal', portalKind })),
    ...[0, 1, 2].map(depth => ({ kind: 'community', threadId: thread, depth }))]
  for (const payload of payloads) {
    await push({ ...payload, id, timestamp: 1000 })
    const notice = notifications.at(-1)
    assert.equal(notice.silent, false)
    assert.equal(notice.renotify, true)
    assert.equal(notice.timestamp, 1000)
    assert.equal(notice.tag, id)
    assert.ok(notice.icon && notice.badge && notice.body)
    assert.ok(notice.data.url.startsWith('/student/'))
  }
  assert.equal(notifications.length, payloads.length)
  await push({ id, kind: 'test' })
  assert.equal(notifications.length, payloads.length)
})

test('notification clicks reuse the exact student tab and reject foreign URLs', async () => {
  const href = `/student/results#assessment-result-${thread}`
  let focused = false
  const { push, click, opened, notifications } = worker({ href, windows: [{ url: origin + href, postMessage() {}, focus() { focused = true } }] })
  await push({ id, kind: 'result', url: 'https://outside.example/student/results' })
  assert.equal(notifications[0].data.url, '/student/results')
  await click(notifications[0].data)
  assert.equal(focused, true)
  assert.deepEqual(opened, [])

  const fallback = worker({ responseOk: false })
  await fallback.click({ id, kind: 'result', url: href })
  assert.deepEqual(fallback.opened, [origin + '/student/notifications'])
})
