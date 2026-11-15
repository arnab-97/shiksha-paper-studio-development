import { createHash, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'

const matchesCode = (code: string, expectedHex: string) => {
  const actual = createHash('sha256').update(code.trim().toUpperCase()).digest()
  let expected: Buffer
  try { expected = Buffer.from(expectedHex, 'hex') } catch { return false }
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getStudentSession()
  if (!session) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const { id } = await context.params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Assessment not found.' }, { status: 404 })
  const payload = await request.json().catch(() => null) as { accessCode?: unknown } | null
  const code = typeof payload?.accessCode === 'string' ? payload.accessCode.trim() : ''
  const admin = createAdminClient()
  const [{ data: student }, { data: assignment }, { data: assessment }] = await Promise.all([
    admin.from('students').select('id,owner_id,is_active').eq('id', session.studentId).maybeSingle(), 
    admin.from('assessment_assignments').select('id').eq('assessment_id', id).eq('student_id', session.studentId).maybeSingle(),
    admin.from('assessments').select('id,owner_id,paper_id,status,starts_at,ends_at,access_code_hash,access_code_expires_at').eq('id', id).maybeSingle(), 
  ])
  if (!student?.is_active || !assignment || !assessment || assessment.owner_id !== student.owner_id) return NextResponse.json({ error: 'Assessment is unavailable.' }, { status: 404 })
  const now = Date.now()
  if (assessment.starts_at && new Date(assessment.starts_at).getTime() > now) return NextResponse.json({ error: 'This assessment has not started yet.' }, { status: 409 })
  if (assessment.ends_at && new Date(assessment.ends_at).getTime() <= now) return NextResponse.json({ error: 'The assessment window has ended.' }, { status: 409 })

  const { data: existing } = await admin.from('student_attempts').select('id,status,started_at').eq('assessment_id', id).eq('student_id', session.studentId).maybeSingle()
  let attempt = existing
  if (!attempt) {
    if (!['live', 'scheduled'].includes(assessment.status) || (assessment.status === 'scheduled' && assessment.starts_at && new Date(assessment.starts_at).getTime() > now) || !assessment.access_code_hash || (assessment.access_code_expires_at && new Date(assessment.access_code_expires_at).getTime() <= now) || !code || !matchesCode(code, assessment.access_code_hash)) return NextResponse.json({ error: 'The access code is invalid or expired.' }, { status: 403 })
    const { data: created, error } = await admin.from('student_attempts').insert({ assessment_id: id, student_id: session.studentId, status: 'in_progress' }).select('id,status,started_at').maybeSingle()
    if (error || !created) {
      const { data: raced } = await admin.from('student_attempts').select('id,status,started_at').eq('assessment_id', id).eq('student_id', session.studentId).maybeSingle()
      if (!raced) return NextResponse.json({ error: 'The assessment could not be started.' }, { status: 409 })
      attempt = raced
    } else attempt = created
  }
  if (attempt.status !== 'in_progress') return NextResponse.json({ error: 'This attempt has already been submitted.' }, { status: 409 })
  const { data: paper } = await admin.from('question_papers').select('duration_minutes,owner_id').eq('id', assessment.paper_id).maybeSingle()
  if (paper?.owner_id !== assessment.owner_id) return NextResponse.json({ error: 'Assessment is unavailable.' }, { status: 404 })
  return NextResponse.json({ attemptId: attempt.id, startedAt: attempt.started_at, durationMinutes: paper?.duration_minutes ?? 60 }, { headers: { 'Cache-Control': 'no-store' } })
}
