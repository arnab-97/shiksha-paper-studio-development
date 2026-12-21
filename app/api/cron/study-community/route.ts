import { timingSafeEqual } from 'node:crypto'
import { communityEnabled, communityError, communityJson } from '@/lib/community/server'
import { recoverCommunityModeration } from '@/lib/community/dispatch'

export async function GET(request: Request) {
  if (!communityEnabled()) return communityJson({ enabled: false })
  const secret = process.env.CRON_SECRET
  const supplied = Buffer.from(request.headers.get('authorization') ?? '')
  if (!secret) return communityJson({ error: 'Unavailable.' }, 503)
  const expected = Buffer.from(`Bearer ${secret}`)
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return communityJson({ error: 'Unauthorized.' }, 401)
  try { return communityJson(await recoverCommunityModeration()) }
  catch (error) { return communityError(error) }
}
