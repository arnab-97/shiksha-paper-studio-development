import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { communityEnabled, communityError, communityNotices, forMember } from '@/lib/community/server'
import { ensureDailyFact, listPortalNotifications, markPortalNotificationsRead, unreadPortalCount } from '@/lib/portal-notifications'
import { getStudentSession } from '@/lib/student-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { getPushDevice, getStudentPushKeys, rememberPushDevice, removeDeviceAlerts, studentUuid } from '@/lib/student-push-device'
import { parseStudentSubscription } from '@/lib/student-push-input'

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

async function authorizedStudent() {
  const session = await getStudentSession()
  if (!session) return null
  const admin = createAdminClient()
  const { data, error } = await admin.from('students').select('id,owner_id,class_level').eq('id', session.studentId).eq('is_active', true).maybeSingle()
  return !error && data ? { admin, studentId: data.id as string, ownerId: data.owner_id as string, classLevel: data.class_level as number } : null
}

function foreignRequest(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  return Boolean(site && site !== 'same-origin')
}

function safeStudentLink(value: unknown) {
  if (typeof value !== 'string') return '/student/notifications'
  try {
    const url = new URL(value, 'https://study-desk.invalid')
    if (url.origin !== 'https://study-desk.invalid' || !url.pathname.startsWith('/student/')) return '/student/notifications'
    return `${url.pathname}${url.search}${url.hash}`
  } catch { return '/student/notifications' }
}

async function readObject(request: Request): Promise<Record<string, unknown> | null> {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json' || !request.body) return null
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let input = ''
  let bytes = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > 16384) { await reader.cancel(); return null }
      input += decoder.decode(value, { stream: true })
    }
    const parsed: unknown = JSON.parse(input + decoder.decode())
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null
  } catch { return null }
}

function uuidList(value: unknown, limit = 100) {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && studentUuid.test(id)))].slice(0, limit)
}

export async function GET(request: Request) {
  const access = await authorizedStudent()
  if (!access) return reply({ error: 'Sign in required.' }, 401)
  const { admin, studentId, ownerId, classLevel } = access
  const identity = { role: 'student' as const, account: studentId }
  const params = new URL(request.url).searchParams
  if (params.get('summary') === 'community') {
    try { return reply({ unread: (await communityNotices(identity, true)).unread }) }
    catch { return reply({ error: 'Community notifications could not be loaded.' }, 503) }
  }
  if (params.get('summary') === 'all') {
    const [release, portal, community] = await Promise.all([
      admin.from('student_release_inbox').select('id', { count: 'exact', head: true }).eq('student_id', studentId).is('read_at', null),
      unreadPortalCount(admin, studentId).catch(() => 0),
      communityNotices(identity, true).then(result => result.unread).catch(() => 0),
    ])
    return reply({ unread: (release.count ?? 0) + portal + community })
  }
  const rawPage = params.get('communityPage') ?? '0'
  if (!/^\d{1,4}$/.test(rawPage) || Number(rawPage) > 1000) return reply({ error: 'Invalid community inbox page.' }, 400)
  const device = await getPushDevice()
  const [inbox, subscription, community, portal, dailyFact] = await Promise.all([
    admin.from('student_release_inbox').select('id,assessment_id,kind,title,created_at,read_at').eq('student_id', studentId).order('created_at', { ascending: false }).order('id').limit(50),
    device ? admin.from('student_push_subscriptions').select('id').eq('student_id', studentId).eq('device_id', device).maybeSingle() : null,
    communityNotices(identity, false, Number(rawPage) * 50).catch(() => null),
    listPortalNotifications(admin, studentId).catch(() => null),
    ensureDailyFact(admin, { ownerId, classLevel, studentId }).catch(() => null),
  ])
  if (inbox.error || subscription?.error) return reply({ error: 'Notifications could not be loaded.' }, 503)
  const releaseUnread = (inbox.data ?? []).filter(notice => !notice.read_at).length
  const portalNotices = portal ?? []
  const portalUnread = portalNotices.filter(notice => !notice.read_at).length
  return reply({
    notices: inbox.data,
    releaseUnread,
    portalNotices,
    portalUnread,
    portalUnavailable: !portal,
    dailyFact,
    communityNotices: community?.rows.slice(0, 50) ?? [],
    communityUnread: community?.unread ?? 0,
    communityMore: (community?.rows.length ?? 0) > 50,
    communityUnavailable: !community,
    deviceEnabled: Boolean(subscription?.data),
  })
}

async function markItemsRead(access: NonNullable<Awaited<ReturnType<typeof authorizedStudent>>>, items: unknown) {
  const { admin, studentId } = access
  if (!Array.isArray(items)) return false
  const portalIds: string[] = []
  const releaseIds: string[] = []
  const communityIds: string[] = []
  for (const item of items.slice(0, 100)) {
    if (!item || typeof item !== 'object') continue
    const entry = item as Record<string, unknown>
    if (typeof entry.id !== 'string' || !studentUuid.test(entry.id)) continue
    if (entry.source === 'portal') portalIds.push(entry.id)
    else if (entry.source === 'release') releaseIds.push(entry.id)
    else if (entry.source === 'community') communityIds.push(entry.id)
  }
  const results = await Promise.all([
    portalIds.length ? markPortalNotificationsRead(admin, studentId, portalIds) : true,
    releaseIds.length ? admin.from('student_release_notifications').update({ read_at: new Date().toISOString() }).eq('student_id', studentId).in('id', releaseIds).is('read_at', null).then(result => !result.error) : true,
    ...communityIds.map(id => communityEnabled() ? forMember<object>('receipt', { role: 'student', account: studentId }, { p_notice: id }).then(() => true).catch(() => false) : Promise.resolve(true)),
  ])
  return results.every(Boolean)
}

export async function PATCH(request: Request) {
  if (foreignRequest(request)) return reply({ error: 'Forbidden.' }, 403)
  const access = await authorizedStudent()
  if (!access) return reply({ error: 'Sign in required.' }, 401)
  const body = await readObject(request)
  const { admin, studentId } = access
  if (body?.action === 'read') {
    if (!Array.isArray(body.items)) return reply({ error: 'Invalid notification list.' }, 400)
    const ok = await markItemsRead(access, body.items)
    return ok ? reply({ ok: true }) : reply({ error: 'Some notifications could not be updated.' }, 503)
  }
  if (typeof body?.id !== 'string' || !studentUuid.test(body.id)) return reply({ error: 'Invalid notification.' }, 400)
  if (body.kind === 'community') {
    if (!communityEnabled()) return reply({ error: 'Notification not found.' }, 404)
    try { return reply(await forMember<object>('receipt', { role: 'student', account: studentId }, { p_notice: body.id })) }
    catch (error) { return communityError(error) }
  }
  if (body.kind === 'portal') {
    const ids = uuidList(body.ids)
    const { data: visible } = await admin.from('student_notifications').select('id,link_href').eq('student_id', studentId).eq('id', body.id).maybeSingle()
    if (!visible) return reply({ error: 'Notification not found.' }, 404)
    const ok = await markPortalNotificationsRead(admin, studentId, ids.length ? [body.id, ...ids] : [body.id])
    return ok ? reply({ ok: true, href: safeStudentLink(visible.link_href) }) : reply({ error: 'Notification could not be updated.' }, 503)
  }
  const visible = await admin.from('student_release_inbox').select('id,assessment_id,kind').eq('student_id', studentId).eq('id', body.id).maybeSingle()
  if (visible.error) return reply({ error: 'Notification could not be updated.' }, 503)
  if (!visible.data) return reply({ error: 'Notification not found.' }, 404)
  const { error } = await admin.from('student_release_notifications').update({ read_at: new Date().toISOString() }).eq('student_id', studentId).eq('id', body.id).is('read_at', null)
  const { assessment_id: assessment, kind } = visible.data
  const href = kind === 'result' ? `/student/results#assessment-result-${assessment}` : `/student/assessments#assessment-access-${assessment}`
  return error ? reply({ error: 'Notification could not be updated.' }, 503) : reply({ ok: true, href })
}

export async function POST(request: Request) {
  if (foreignRequest(request)) return reply({ error: 'Forbidden.' }, 403)
  const access = await authorizedStudent()
  if (!access) return reply({ error: 'Sign in required.' }, 401)
  const body = await readObject(request)
  const { admin, studentId } = access
  if (body?.action === 'prepare') {
    try {
      const keys = await getStudentPushKeys(admin, true)
      if (keys) return reply({ publicKey: keys.public_key })
    } catch { /* The inbox remains available if push setup fails. */ }
    return reply({ error: 'Device alerts are temporarily unavailable.' }, 503)
  }
  const subscription = parseStudentSubscription(body?.subscription)
  if (body?.action !== 'enable' || !subscription) return reply({ error: 'This browser could not provide a supported push subscription.' }, 400)
  const existingDevice = await getPushDevice()
  const deviceId = existingDevice ?? randomUUID()
  const existing = await admin.from('student_push_subscriptions').select('endpoint,p256dh,auth_key').eq('device_id', deviceId).eq('student_id', studentId).maybeSingle()
  if (existing.error) return reply({ error: 'Device alerts could not be saved.' }, 503)
  if (existing.data?.endpoint !== subscription.endpoint || existing.data?.p256dh !== subscription.p256dh || existing.data?.auth_key !== subscription.auth_key) {
    const { error } = await admin.from('student_push_subscriptions').upsert({ ...subscription, student_id: studentId, device_id: deviceId, created_at: new Date().toISOString() }, { onConflict: 'student_id,device_id' })
    if (error) return reply({ error: 'Device alerts could not be saved. Try turning them off and on again.' }, error.code === '23505' ? 409 : 503)
  }
  await rememberPushDevice(deviceId)
  return reply({ ok: true })
}

export async function DELETE(request: Request) {
  if (foreignRequest(request)) return reply({ error: 'Forbidden.' }, 403)
  const access = await authorizedStudent()
  if (!access) return reply({ error: 'Sign in required.' }, 401)
  try { await removeDeviceAlerts(access.studentId, 'own') }
  catch { return reply({ error: 'Device alerts could not be turned off. Please try again.' }, 503) }
  return reply({ ok: true })
}
