import { communityEnabled, communityRpc } from '@/lib/community/server'
import { localPrivacyVerdict } from '@/lib/community/privacy'

type Claim = { claimId: string; title: string | null; body: string; attempt: number }

async function screenRevision(revisionId: string) {
  'use step'
  if (!communityEnabled()) return
  const claim = await communityRpc<Claim | null>('claim', { p_revision: revisionId })
  if (!claim) return
  const verdict = localPrivacyVerdict(claim.title, claim.body) ?? 'manual_only'
  await communityRpc('finish', { p_revision: revisionId, p_claim: claim.claimId, p_verdict: verdict })
}

export async function screenStudyCommunityRevision(revisionId: string) {
  'use workflow'
  await screenRevision(revisionId)
}
