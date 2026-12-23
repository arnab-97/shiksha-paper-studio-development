import { timingSafeEqual } from 'node:crypto'
import { communityEnabled, communityError, communityJson, communityRpc } from '@/lib/community/server'
import { dispatchCommunityRevision } from '@/lib/community/dispatch'

export async function GET(request: Request) {
  if (!communityEnabled()) return communityJson({ enabled: false })
  const secret = process.env.CRON_SECRET
  const supplied = Buffer.from(request.headers.get('authorization') ?? '')
  if (!secret) return communityJson({ error: 'Unavailable.' }, 503)
  const expected = Buffer.from(`Bearer ${secret}`)
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return communityJson({ error: 'Unauthorized.' }, 401)
  try {
    const pending = await communityRpc<string[]>('maintenance')
    for (let index = 0; index < pending.length; index += 10) {
      await Promise.all(pending.slice(index, index + 10).map(dispatchCommunityRevision))
    }
    return communityJson({ ok: true })
  }
  catch (error) { return communityError(error) }
}
