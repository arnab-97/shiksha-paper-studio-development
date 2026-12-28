import 'server-only'

import { randomUUID } from 'node:crypto'
import webPush from 'web-push'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentPushKeys } from '@/lib/student-push-device'
import { allowedPushEndpoint } from '@/lib/student-push-input'

const batchSize = 24
const parallelSends = 6

type PortalPushKind = 'storybook_published' | 'daily_syllabus_fact' | 'missed_exam_alert'
type PortalPushNotice = { studentId: string; notificationId: string; kind: PortalPushKind }
type StudentPushPayload = { id: string; url?: string | null; timestamp?: number } & (
  { kind: 'exam' | 'result' } | { kind: 'portal'; portalKind: PortalPushKind } | { kind: 'community'; threadId: string; depth: number }
)

export async function sendStudentDeviceAlert(subscription: { endpoint: string; p256dh: string; auth: string }, payload: StudentPushPayload, keys: { public_key: string; private_key: string }) {
  const endpoint = allowedPushEndpoint(subscription.endpoint)
  if (!endpoint) return 'expired'
  try {
    await webPush.sendNotification({ endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify(payload), {
      vapidDetails: { subject: 'https://shiksha.studio', publicKey: keys.public_key, privateKey: keys.private_key },
      TTL: 3600, urgency: 'normal', timeout: 6000, topic: payload.id.replaceAll('-', ''),
    })
    return 'sent'
  } catch (cause) {
    const status = cause && typeof cause === 'object' && 'statusCode' in cause ? cause.statusCode : null
    if (status === 404 || status === 410) return 'expired'
    if (typeof status !== 'number' || status === 401 || status === 403 || status === 408 || status === 429 || status >= 500) throw new Error('Push provider is temporarily unavailable.')
    return 'rejected'
  }
}

export async function deliverPortalNotificationBatch(admin: ReturnType<typeof createAdminClient>, notices: PortalPushNotice[]) {
  const requested = new Map(notices.map(notice => [notice.notificationId, notice]))
  if (!requested.size) return true

  const { data: notificationRows, error: notificationError } = await admin.from('student_notifications')
    .select('id,student_id,kind,created_at,link_href').in('id', [...requested.keys()])
  if (notificationError) return false
  const validNotifications = (notificationRows ?? []).filter(row => {
    const expected = requested.get(row.id as string)
    return expected !== undefined && expected.studentId === row.student_id && expected.kind === row.kind
  })
  const studentIds = [...new Set(validNotifications.map(row => row.student_id as string))]
  if (!studentIds.length) return true

  const [{ data: students, error: studentError }, { data: subscriptions, error: subscriptionError }] = await Promise.all([
    admin.from('students').select('id').in('id', studentIds).eq('is_active', true),
    admin.from('student_push_subscriptions').select('id,student_id,endpoint,p256dh,auth_key,created_at').in('student_id', studentIds),
  ])
  if (studentError || subscriptionError) return false
  const activeStudents = new Set((students ?? []).map(student => student.id as string))
  const activeNotifications = validNotifications.filter(row => activeStudents.has(row.student_id as string))
  if (!activeNotifications.length || !subscriptions?.length) return true

  let keys
  try { keys = await getStudentPushKeys(admin) } catch { return false }
  if (!keys) return true

  const targets = activeNotifications.flatMap(notification => (subscriptions ?? [])
    .filter(subscription => subscription.student_id === notification.student_id && Date.parse(subscription.created_at as string) <= Date.parse(notification.created_at as string))
    .map(subscription => ({ notification, subscription, kind: requested.get(notification.id as string)!.kind })))
  let retryableFailure = false

  for (let index = 0; index < targets.length; index += parallelSends) {
    const outcomes = await Promise.allSettled(targets.slice(index, index + parallelSends).map(async ({ notification, subscription, kind }) => {
      const result = await sendStudentDeviceAlert({ endpoint: subscription.endpoint, p256dh: subscription.p256dh, auth: subscription.auth_key }, {
        kind: 'portal', id: notification.id, portalKind: kind, url: notification.link_href, timestamp: Date.parse(notification.created_at),
      }, keys)
      if (result === 'expired') await admin.from('student_push_subscriptions').delete().eq('id', subscription.id).eq('student_id', subscription.student_id).eq('endpoint', subscription.endpoint).eq('p256dh', subscription.p256dh).eq('auth_key', subscription.auth_key)
    }))
    if (outcomes.some(outcome => outcome.status === 'rejected')) retryableFailure = true
  }

  return !retryableFailure
}

export async function deliverReleaseBatch(assessmentId: string, kind: 'exam' | 'result', cursor: string | null) {
  const admin = createAdminClient()
  const query = admin.from('student_release_push_targets').select('notification_id,subscription_id').eq('assessment_id', assessmentId).eq('kind', kind).order('subscription_id').limit(batchSize)
  if (cursor) query.gt('subscription_id', cursor)
  const { data, error } = await query
  if (error) throw new Error('Could not load eligible push targets.')
  if (!data.length) return null
  const keys = await getStudentPushKeys(admin)
  if (!keys) throw new Error('Push signing keys unavailable.')
  const claim = randomUUID()
  let shouldRetry = false
  for (let index = 0; index < data.length; index += parallelSends) {
    const outcomes = await Promise.allSettled(data.slice(index, index + parallelSends).map(async ({ notification_id, subscription_id }) => {
      const claimed = await admin.rpc('claim_student_push', { p_notice: notification_id, p_device: subscription_id, p_claim: claim })
      if (claimed.error) throw new Error('Could not claim the notification.')
      if (!claimed.data) return
      const target = await admin.from('student_release_push_targets').select('endpoint,p256dh,auth_key,student_id')
        .eq('notification_id', notification_id).eq('subscription_id', subscription_id).eq('assessment_id', assessmentId).eq('kind', kind).maybeSingle()
      if (target.error) throw new Error('Could not recheck delivery access.')
      if (!target.data) return
      const { endpoint, p256dh, auth_key, student_id } = target.data
      const url = kind === 'result' ? `/student/results#assessment-result-${assessmentId}` : `/student/assessments#assessment-access-${assessmentId}`
      const result = await sendStudentDeviceAlert({ endpoint, p256dh, auth: auth_key }, { kind, id: notification_id, url }, keys).catch(async error => {
        await admin.from('student_push_deliveries').update({ claimed_until: new Date(0).toISOString() })
          .eq('notification_id', notification_id).eq('subscription_id', subscription_id).eq('claim', claim).eq('done', false)
        throw error
      })
      const outcome = result === 'expired'
        ? await admin.from('student_push_subscriptions').delete().eq('id', subscription_id).eq('student_id', student_id).eq('endpoint', endpoint).eq('p256dh', p256dh).eq('auth_key', auth_key)
        : await admin.from('student_push_deliveries').update({ done: true }).eq('notification_id', notification_id).eq('subscription_id', subscription_id).eq('claim', claim)
      if (outcome.error) throw new Error('Could not save the push outcome.')
    }))
    if (outcomes.some(outcome => outcome.status === 'rejected')) shouldRetry = true
  }
  if (shouldRetry) throw new Error('Some device alerts could not be delivered.')
  return data.length === batchSize ? data[data.length - 1].subscription_id as string : null
}
