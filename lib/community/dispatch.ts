import 'server-only'
import { start } from 'workflow/api'
import { screenStudyCommunityRevision } from '@/workflows/study-community'
import { communityRpc } from './server'

export async function dispatchCommunityRevision(revisionId: string) {
  try {
    if (await communityRpc<boolean>('reserve_dispatch', { p_revision: revisionId })) {
      await start(screenStudyCommunityRevision, [revisionId])
    }
  } catch {
    // The database keeps the job available for scheduled recovery after its lease expires.
  }
}
