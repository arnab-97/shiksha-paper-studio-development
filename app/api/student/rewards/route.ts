import { NextResponse } from 'next/server'
import { getRewardsProfile, redeemReward, RewardError } from '@/lib/rewards'
import { getStudentSession } from '@/lib/student-session'
import { createAdminClient } from '@/lib/supabase/admin'

const headers = { 'Cache-Control': 'private, no-store' }

async function activeStudent() {
  const session = await getStudentSession()
  if (!session) return null
  const admin = createAdminClient()
  const { data, error } = await admin.from('students').select('id,owner_id').eq('id', session.studentId).eq('is_active', true).maybeSingle()
  return !error && data ? { admin, studentId: data.id as string, ownerId: data.owner_id as string } : null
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
  let body: unknown
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400, headers }) }
  const itemId = body && typeof body === 'object' && typeof (body as { itemId?: unknown }).itemId === 'string' ? (body as { itemId: string }).itemId : ''
  if (!/^[a-z-]{3,40}$/.test(itemId)) return NextResponse.json({ error: 'Choose a reward to redeem.' }, { status: 400, headers })
  const rawAction = body && typeof body === 'object' ? (body as { action?: unknown }).action : undefined
  const action = rawAction === 'equip' || rawAction === 'unequip' || rawAction === 'redeem' ? rawAction : undefined
  try {
    const result = await redeemReward(access.admin, { studentId: access.studentId, ownerId: access.ownerId, itemId, action })
    return NextResponse.json(result, { headers })
  } catch (error) {
    if (error instanceof RewardError) return NextResponse.json({ error: error.message }, { status: error.status, headers })
    return NextResponse.json({ error: 'Reward could not be redeemed. Please try again.' }, { status: 503, headers })
  }
}
