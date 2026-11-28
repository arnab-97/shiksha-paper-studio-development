import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getStudentSession()
  if (!session) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const { id } = await context.params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Assessment not found.' }, { status: 404 })
  const admin = createAdminClient()
  const [{ data: assessment }, { data: student }, { data: attempt }, { data: assignment }] = await Promise.all([
    admin.from('assessments').select('id,owner_id').eq('id', id).maybeSingle(),
    admin.from('students').select('id,owner_id,is_active').eq('id', session.studentId).maybeSingle(),
    admin.from('student_attempts').select('id,status,focus_events').eq('assessment_id', id).eq('student_id', session.studentId).maybeSingle(),
    admin.from('assessment_assignments').select('id').eq('assessment_id', id).eq('student_id', session.studentId).maybeSingle(),
  ])
  if (!assessment || !student?.is_active || assessment.owner_id !== student.owner_id || !attempt || !assignment) return NextResponse.json({ error: 'Assessment not found.' }, { status: 404 })
  if (attempt.status !== 'in_progress') return NextResponse.json({ error: 'This attempt is no longer open.' }, { status: 409 })
  const count = Math.max(0, Number(attempt.focus_events) || 0)
  const { error } = await admin.from('student_attempts').update({ focus_events: count + 1 }).eq('id', attempt.id).eq('status', 'in_progress').eq('focus_events', count)
  if (error) return NextResponse.json({ error: 'Focus event could not be recorded.' }, { status: 500 })
  return NextResponse.json({ recorded: true }, { headers: { 'Cache-Control': 'no-store' } })
}
