import 'server-only'

import { randomUUID } from 'node:crypto'
import webPush from 'web-push'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentPushKeys } from '@/lib/student-push-device'
import { allowedPushEndpoint } from '@/lib/student-push-input'

const batchSize = 24
const parallelSends = 6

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
      const endpoint = allowedPushEndpoint(target.data.endpoint)
      let expired = !endpoint
      if (endpoint) {
        try {
          await webPush.sendNotification({ endpoint, keys: { p256dh: target.data.p256dh, auth: target.data.auth_key } }, JSON.stringify({ kind, id: notification_id }), {
            vapidDetails: { subject: 'https://shiksha.studio', publicKey: keys.public_key, privateKey: keys.private_key },
            TTL: 3600, urgency: 'normal', timeout: 6000, topic: notification_id.replaceAll('-', ''),
          })
        } catch (cause) {
          const status = cause && typeof cause === 'object' && 'statusCode' in cause ? cause.statusCode : null
          expired = status === 404 || status === 410
          if (!expired && (typeof status !== 'number' || status === 401 || status === 403 || status === 408 || status === 429 || status >= 500)) {
            await admin.from('student_push_deliveries').update({ claimed_until: new Date(0).toISOString() })
              .eq('notification_id', notification_id).eq('subscription_id', subscription_id).eq('claim', claim).eq('done', false)
            throw new Error('Push provider is temporarily unavailable.')
          }
        }
      }
      const outcome = expired
        ? await admin.from('student_push_subscriptions').delete().eq('id', subscription_id).eq('student_id', target.data.student_id).eq('endpoint', target.data.endpoint).eq('p256dh', target.data.p256dh).eq('auth_key', target.data.auth_key)
        : await admin.from('student_push_deliveries').update({ done: true }).eq('notification_id', notification_id).eq('subscription_id', subscription_id).eq('claim', claim)
      if (outcome.error) throw new Error('Could not save the push outcome.')
    }))
    if (outcomes.some(outcome => outcome.status === 'rejected')) shouldRetry = true
  }
  if (shouldRetry) throw new Error('Some device alerts could not be delivered.')
  return data.length === batchSize ? data[data.length - 1].subscription_id as string : null
}
