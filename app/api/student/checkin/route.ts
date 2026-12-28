import { NextResponse } from 'next/server'
import { dailyCheckIn, getRewardsProfile, RewardError } from '@/lib/rewards'
import { getStudentSession } from '@/lib/student-session'
import { getClassmate } from '@/lib/student-classmates'
import { createAdminClient } from '@/lib/supabase/admin'

const headers = { 'Cache-Control': 'private, no-store' }

async function activeStudent() {
  const session = await getStudentSession()
  if (!session) return null
  const { data, error } = await createAdminClient().from('students').select('id,owner_id').eq('id', session.studentId).eq('is_active', true).maybeSingle()
  return !error && data ? { admin: createAdminClient(), studentId: data.id as string, ownerId: data.owner_id as string } : null
}

function foreign(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  return Boolean(site && site !== 'same-origin')
}

export async function GET() {
  const access = await activeStudent()
  if (!access) return NextResponse.json({ error: 'Sign in required.' }, { status: 401, headers })
  try { return NextResponse.json({ profile: await getRewardsProfile(access.admin, access.studentId, access.ownerId) }, { headers }) }
  catch { return NextResponse.json({ error: 'Rewards could not be loaded.' }, { status: 503, headers }) }
}

export async function POST(request: Request) {
  if (foreign(request)) return NextResponse.json({ error: 'Forbidden.' }, { status: 403, headers })
  const access = await activeStudent()
  if (!access) return NextResponse.json({ error: 'Sign in required.' }, { status: 401, headers })
  try {
    const result = await dailyCheckIn(access.admin, { studentId: access.studentId, ownerId: access.ownerId })
    const monthly = await getClassmate(access.studentId, access.studentId).catch(() => null)
    return NextResponse.json({ ...result, monthly: monthly ? { xp: monthly.xp, stars: monthly.stars } : null }, { headers })
  } catch (error) {
    if (error instanceof RewardError) return NextResponse.json({ error: error.message }, { status: error.status, headers })
    return NextResponse.json({ error: 'Check-in could not be saved. Please try again.' }, { status: 503, headers })
  }
}
