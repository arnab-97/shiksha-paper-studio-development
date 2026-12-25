import { NextResponse } from 'next/server'
import { z } from 'zod'
import { awardStudentActivityReward } from '@/lib/rewards'
import { indiaDate } from '@/lib/portal-time'
import { getStudentSession } from '@/lib/student-session'
import { createAdminClient } from '@/lib/supabase/admin'

const headers = { 'Cache-Control': 'private, no-store' }
const completionSchema = z.strictObject({
  characterCount: z.number().int().min(80).max(3000),
  accuracy: z.number().int().min(80).max(100),
  elapsedMs: z.number().int().min(15_000).max(3_600_000),
})

export async function POST(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin') return NextResponse.json({ error: 'Forbidden.' }, { status: 403, headers })
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return NextResponse.json({ error: 'Invalid request.' }, { status: 400, headers })
  const parsed = completionSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Complete a full typing round before claiming its reward.' }, { status: 400, headers })

  const session = await getStudentSession()
  if (!session) return NextResponse.json({ error: 'Sign in required.' }, { status: 401, headers })
  const admin = createAdminClient()
  const { data: student, error } = await admin.from('students').select('id,owner_id').eq('id', session.studentId).eq('is_active', true).maybeSingle()
  if (error || !student) return NextResponse.json({ error: 'Student account is not active.' }, { status: 401, headers })

  try {
    const awarded = await awardStudentActivityReward(admin, {
      studentId: student.id,
      ownerId: student.owner_id,
      eventType: 'typing-practice',
      sourceId: indiaDate(),
    })
    return NextResponse.json({ awarded, stars: awarded ? 2 : 0, xp: awarded ? 2 : 0 }, { headers })
  } catch {
    return NextResponse.json({ error: 'The typing reward could not be saved. Please try again.' }, { status: 503, headers })
  }
}
