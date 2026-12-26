import { NextResponse } from 'next/server'
import { completeStudentChapter, recordStudentStudyDay, RewardError } from '@/lib/rewards'
import { getStudentSession } from '@/lib/student-session'
import { createAdminClient } from '@/lib/supabase/admin'

const headers = { 'Cache-Control': 'private, no-store' }
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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

export async function POST(request: Request) {
  if (foreign(request)) return NextResponse.json({ error: 'Forbidden.' }, { status: 403, headers })
  const access = await activeStudent()
  if (!access) return NextResponse.json({ error: 'Sign in required.' }, { status: 401, headers })
  let body: unknown
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400, headers }) }
  const kind = body && typeof body === 'object' ? (body as { kind?: unknown }).kind : undefined
  try {
    if (kind === 'daily_fact') {
      const result = await recordStudentStudyDay(access.admin, { studentId: access.studentId, ownerId: access.ownerId, source: 'daily_fact' })
      return NextResponse.json(result, { headers })
    }
    if (kind === 'chapter') {
      const chapterId = (body as { chapterId?: unknown }).chapterId
      if (typeof chapterId !== 'string' || !uuidPattern.test(chapterId)) return NextResponse.json({ error: 'Choose a chapter to complete.' }, { status: 400, headers })
      const result = await completeStudentChapter(access.admin, { studentId: access.studentId, ownerId: access.ownerId, chapterId })
      return NextResponse.json(result, { headers })
    }
    return NextResponse.json({ error: 'Choose a study activity.' }, { status: 400, headers })
  } catch (error) {
    if (error instanceof RewardError) return NextResponse.json({ error: error.message }, { status: error.status, headers })
    return NextResponse.json({ error: 'Your study reward could not be saved. Please try again.' }, { status: 503, headers })
  }
}
