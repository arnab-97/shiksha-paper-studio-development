import { timingSafeEqual } from 'node:crypto'
import { start } from 'workflow/api'
import { HookConflictError } from 'workflow/errors'
import { indiaDate } from '@/lib/portal-time'
import { prepareDailySprints } from '@/workflows/daily-sprint'

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'no-store' }
  const secret = process.env.CRON_SECRET
  if (!secret) return Response.json({ error: 'Scheduler unavailable.' }, { status: 503, headers })
  const supplied = Buffer.from(request.headers.get('authorization') ?? '')
  const expected = Buffer.from(`Bearer ${secret}`)
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return Response.json({ error: 'Unauthorized.' }, { status: 401, headers })
  }

  const date = indiaDate()
  try {
    await start(prepareDailySprints, [date], { hook: { token: `daily-sprint:${date}`, minRetention: '1 hour' } })
    return Response.json({ date, queued: true }, { status: 202, headers })
  } catch (error) {
    if (HookConflictError.is(error)) return Response.json({ date, queued: true }, { status: 202, headers })
    console.error('Daily Sprint scheduler could not start.', { date, error: error instanceof Error ? error.name : 'Unknown' })
    return Response.json({ error: 'Daily Sprint could not be scheduled.' }, { status: 503, headers })
  }
}
