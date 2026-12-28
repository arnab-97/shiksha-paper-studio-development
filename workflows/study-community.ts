import { sleep } from 'workflow'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentPushKeys } from '@/lib/student-push-device'
import { sendStudentDeviceAlert } from '@/lib/student-push-delivery'
import { communityEnabled } from '@/lib/community/server'
import { screenCommunityRevisionOnce } from '@/lib/community/screen'

const pushTargetsSchema = z.array(z.strictObject({
  notificationId: z.string().uuid(), threadId: z.string().uuid(), subscriptionId: z.string().uuid(), studentId: z.string().uuid(),
  endpoint: z.string().min(1), p256dh: z.string().min(1), auth: z.string().min(1), depth: z.number().int().min(0).max(2),
}))
async function deliverCommunityPush(revisionId: string) {
  'use step'
  if (!communityEnabled()) return
  const admin = createAdminClient()
  const { data, error } = await admin.rpc('study_community_push_targets', { p_revision: revisionId })
  if (error) throw new Error('Could not load community push recipients.')
  const parsed = pushTargetsSchema.safeParse(data)
  if (!parsed.success || parsed.data.length === 0) return
  const keys = await getStudentPushKeys(admin)
  if (!keys) return

  for (let offset = 0; offset < parsed.data.length; offset += 6) {
    const outcomes = await Promise.allSettled(parsed.data.slice(offset, offset + 6).map(async target => {
      const result = await sendStudentDeviceAlert(target, { kind: 'community', id: target.notificationId, threadId: target.threadId, depth: target.depth }, keys)
      if (result === 'expired') await admin.from('student_push_subscriptions').delete().eq('id', target.subscriptionId).eq('student_id', target.studentId).eq('endpoint', target.endpoint).eq('p256dh', target.p256dh).eq('auth_key', target.auth)
    }))
    if (outcomes.some(outcome => outcome.status === 'rejected')) throw new Error('Community push delivery is temporarily unavailable.')
  }
}

async function screenRevision(revisionId: string) {
  'use step'
  return screenCommunityRevisionOnce(revisionId)
}

export async function screenStudyCommunityRevision(revisionId: string) {
  'use workflow'
  if (await screenRevision(revisionId) !== 'retry') {
    await deliverCommunityPush(revisionId)
    return
  }
  await sleep('16 seconds')
  if (await screenRevision(revisionId) !== 'retry') {
    await deliverCommunityPush(revisionId)
    return
  }
  await sleep('16 seconds')
  await screenRevision(revisionId)
  await deliverCommunityPush(revisionId)
}

export async function notifyStudyCommunityRevision(revisionId: string) {
  'use workflow'
  await deliverCommunityPush(revisionId)
}
