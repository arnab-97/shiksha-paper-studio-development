import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { communityEnabled, communityError, communityNotices, forMember } from '@/lib/community/server'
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
  const { data, error } = await admin.from('students').select('id').eq('id', session.studentId).eq('is_active', true).maybeSingle()
  return !error && data ? { admin, studentId: data.id } : null
}

function foreignRequest(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  return Boolean(site && site !== 'same-origin')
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
      if (bytes > 8192) { await reader.cancel(); return null }
      input += decoder.decode(value, { stream: true })
    }
    const parsed: unknown = JSON.parse(input + decoder.decode())
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null
  } catch { return null }
}

export async function GET(request: Request) {
  const access = await authorizedStudent()
  if (!access) return reply({ error: 'Sign in required.' }, 401)
  const { admin, studentId } = access
  const identity = { role: 'student' as const, account: studentId }
  const params = new URL(request.url).searchParams
  if (params.get('summary') === 'community') {
    try { return reply({ unread: (await communityNotices(identity, true)).unread }) }
    catch { return reply({ error: 'Community notifications could not be loaded.' }, 503) }
  }
  const rawPage = params.get('communityPage') ?? '0'
  if (!/^\d{1,4}$/.test(rawPage) || Number(rawPage) > 1000) return reply({ error: 'Invalid community inbox page.' }, 400)
  const device = await getPushDevice()
  const [inbox, subscription, community] = await Promise.all([
    admin.from('student_release_inbox').select('id,kind,title,created_at,read_at').eq('student_id', studentId).order('created_at', { ascending: false }).order('id').limit(50),
    device ? admin.from('student_push_subscriptions').select('id').eq('student_id', studentId).eq('device_id', device).maybeSingle() : null,
    communityNotices(identity, false, Number(rawPage) * 50).catch(() => null),
  ])
  if (inbox.error || subscription?.error) return reply({ error: 'Notifications could not be loaded.' }, 503)
  return reply({ notices: inbox.data, communityNotices: community?.rows.slice(0, 50) ?? [], communityUnread: community?.unread ?? 0, communityMore: (community?.rows.length ?? 0) > 50, communityUnavailable: !community, deviceEnabled: Boolean(subscription?.data) })
}

export async function PATCH(request: Request) {
  if (foreignRequest(request)) return reply({ error: 'Forbidden.' }, 403)
  const access = await authorizedStudent()
  if (!access) return reply({ error: 'Sign in required.' }, 401)
  const body = await readObject(request)
  if (typeof body?.id !== 'string' || !studentUuid.test(body.id)) return reply({ error: 'Invalid notification.' }, 400)
  const { admin, studentId } = access
  if (body.kind === 'community') {
    if (!communityEnabled()) return reply({ error: 'Notification not found.' }, 404)
    try { return reply(await forMember<object>('receipt', { role: 'student', account: studentId }, { p_notice: body.id })) }
    catch (error) { return communityError(error) }
  }
  const visible = await admin.from('student_release_inbox').select('id').eq('student_id', studentId).eq('id', body.id).maybeSingle()
  if (visible.error) return reply({ error: 'Notification could not be updated.' }, 503)
  if (!visible.data) return reply({ error: 'Notification not found.' }, 404)
  const { error } = await admin.from('student_release_notifications').update({ read_at: new Date().toISOString() }).eq('student_id', studentId).eq('id', body.id).is('read_at', null)
  return error ? reply({ error: 'Notification could not be updated.' }, 503) : reply({ ok: true })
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
