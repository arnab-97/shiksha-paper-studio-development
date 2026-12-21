import 'server-only'
import { start } from 'workflow/api'
import { screenStudyCommunityRevision } from '@/workflows/study-community'
import { communityRpc } from './server'

export async function dispatchCommunityRevision(revisionId: string) {
  try {
    const reserved = await communityRpc<boolean>('reserve_dispatch', { p_revision: revisionId })
    if (!reserved) return true
    await start(screenStudyCommunityRevision, [revisionId])
    return true
  } catch { return false }
}

export async function recoverCommunityModeration() {
  const revisionIds = await communityRpc<string[]>('maintenance')
  let failed = 0
  for (let index = 0; index < revisionIds.length; index += 5) {
    const sent = await Promise.all(revisionIds.slice(index, index + 5).map(dispatchCommunityRevision))
    failed += sent.filter(ok => !ok).length
  }
  return { attempted: revisionIds.length, failed }
}
