import 'server-only'
import { after } from 'next/server'
import { start } from 'workflow/api'
import { notifyStudyCommunityRevision, screenStudyCommunityRevision } from '@/workflows/study-community'
import { screenCommunityRevisionOnce } from './screen'
import { communityRpc } from './server'

export async function dispatchCommunityRevision(revisionId: string) {
  let reserved = false
  try {
    reserved = await communityRpc<boolean>('reserve_dispatch', { p_revision: revisionId })
    if (reserved) await start(screenStudyCommunityRevision, [revisionId])
  } catch {
    if (!reserved) return
    after(async () => {
      try {
        if (await screenCommunityRevisionOnce(revisionId) === 'done') await dispatchCommunityNotification(revisionId)
      } catch {
        // The database keeps the job available for scheduled recovery after its lease expires.
      }
    })
  }
}

export async function dispatchCommunityNotification(revisionId: string) {
  try {
    await start(notifyStudyCommunityRevision, [revisionId], {
      hook: { token: `community-notification:${revisionId}`, minRetention: '90 days' },
    })
  } catch {
    // In-app notices remain available even if a device alert cannot be queued.
  }
}
