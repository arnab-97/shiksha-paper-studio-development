import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'

const validId = (value: string) => /^[0-9a-f-]{36}$/i.test(value)
const MAX_PAUSE_SECONDS = 15 * 60

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getStudentSession()
  if (!session) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const { id } = await context.params
  if (!validId(id)) return NextResponse.json({ error: 'Assessment not found.' }, { status: 404 })
  const body = await request.json().catch(() => null) as { offlineSeconds?: unknown } | null
  const offlineSeconds = typeof body?.offlineSeconds === 'number' && Number.isFinite(body.offlineSeconds)
    ? Math.min(MAX_PAUSE_SECONDS, Math.max(0, Math.floor(body.offlineSeconds)))
    : 0
  const admin = createAdminClient()
  const [{ data: assessment }, { data: student }, { data: attempt }, { data: assignment }] = await Promise.all([
    admin.from('assessments').select('id,owner_id').eq('id', id).maybeSingle(),
    admin.from('students').select('id,owner_id,is_active').eq('id', session.studentId).maybeSingle(),
    admin.from('student_attempts').select('id,status,paused_seconds,pause_started_at').eq('assessment_id', id).eq('student_id', session.studentId).maybeSingle(),
    admin.from('assessment_assignments').select('id').eq('assessment_id', id).eq('student_id', session.studentId).maybeSingle(),
  ])
  if (!assessment || !student?.is_active || assessment.owner_id !== student.owner_id || !attempt || !assignment) return NextResponse.json({ error: 'Assessment not found.' }, { status: 404 })
  if (attempt.status !== 'in_progress') return NextResponse.json({ error: 'This attempt is no longer open.' }, { status: 409 })

  const now = new Date()
  const totalPaused = Math.max(0, Number(attempt.paused_seconds) || 0)
  const updatedPause = Math.min(MAX_PAUSE_SECONDS, totalPaused + offlineSeconds)
  const { error } = await admin.from('student_attempts').update({ paused_seconds: updatedPause, pause_started_at: null }).eq('id', attempt.id).eq('status', 'in_progress')
  if (error) return NextResponse.json({ error: 'Exam recovery could not be saved. Keep this page open and retry.' }, { status: 500 })
  return NextResponse.json({ pausedSeconds: updatedPause, resumedAt: now.toISOString() }, { headers: { 'Cache-Control': 'no-store' } })
}
