import { timingSafeEqual } from 'node:crypto'
import { communityEnabled, communityError, communityJson, communityRpc } from '@/lib/community/server'

export async function GET(request: Request) {
  if (!communityEnabled()) return communityJson({ enabled: false })
  const secret = process.env.CRON_SECRET
  const supplied = Buffer.from(request.headers.get('authorization') ?? '')
  if (!secret) return communityJson({ error: 'Unavailable.' }, 503)
  const expected = Buffer.from(`Bearer ${secret}`)
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return communityJson({ error: 'Unauthorized.' }, 401)
  try {
    await communityRpc('maintenance')
    return communityJson({ ok: true })
  }
  catch (error) { return communityError(error) }
}
