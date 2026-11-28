import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getStudentSession } from '@/lib/student-session'

const uuid = /^[0-9a-f-]{36}$/i
const messageSchema = z.object({ body: z.string().trim().min(1).max(2000), studentId: z.string().uuid().optional() })

async function resolveThread(assessmentId: string, requestedStudentId?: string) {
  const admin = createAdminClient()
  const studentSession = await getStudentSession()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (studentSession) {
    const [{ data: student }, { data: assignment }, { data: assessment }] = await Promise.all([
      admin.from('students').select('id,owner_id,is_active').eq('id', studentSession.studentId).maybeSingle(),
      admin.from('assessment_assignments').select('id').eq('assessment_id', assessmentId).eq('student_id', studentSession.studentId).maybeSingle(),
      admin.from('assessments').select('id,owner_id').eq('id', assessmentId).maybeSingle(),
    ])
    if (!student?.is_active || !assignment || !assessment || assessment.owner_id !== student.owner_id) return null
    return { admin, assessmentId, studentId: student.id, ownerId: student.owner_id, senderRole: 'student' as const }
  }
  if (!user) return null
  if (!requestedStudentId || !uuid.test(requestedStudentId)) return null
  const [{ data: assessment }, { data: student }, { data: assignment }] = await Promise.all([
    admin.from('assessments').select('id,owner_id').eq('id', assessmentId).eq('owner_id', user.id).maybeSingle(),
    admin.from('students').select('id,owner_id').eq('id', requestedStudentId).eq('owner_id', user.id).maybeSingle(),
    admin.from('assessment_assignments').select('id').eq('assessment_id', assessmentId).eq('student_id', requestedStudentId).maybeSingle(),
  ])
  if (!assessment || !student || !assignment) return null
  return { admin, assessmentId, studentId: student.id, ownerId: user.id, senderRole: 'teacher' as const }
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  if (!uuid.test(id)) return NextResponse.json({ error: 'Assessment not found.' }, { status: 404 })
  const studentId = new URL(request.url).searchParams.get('studentId') ?? undefined
  const thread = await resolveThread(id, studentId)
  if (!thread) return NextResponse.json({ error: 'Message thread not found.' }, { status: 404 })
  const { data, error } = await thread.admin.from('assessment_messages').select('id,sender_role,body,created_at').eq('assessment_id', id).eq('student_id', thread.studentId).eq('owner_id', thread.ownerId).order('created_at', { ascending: true }).limit(100)
  if (error) return NextResponse.json({ error: 'Messages could not be loaded.' }, { status: 500 })
  return NextResponse.json({ messages: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  if (!uuid.test(id)) return NextResponse.json({ error: 'Assessment not found.' }, { status: 404 })
  const parsed = messageSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Enter a message up to 2,000 characters.' }, { status: 400 })
  const thread = await resolveThread(id, parsed.data.studentId)
  if (!thread) return NextResponse.json({ error: 'Message thread not found.' }, { status: 404 })
  const { data, error } = await thread.admin.from('assessment_messages').insert({ assessment_id: id, student_id: thread.studentId, owner_id: thread.ownerId, sender_role: thread.senderRole, body: parsed.data.body }).select('id,sender_role,body,created_at').single()
  if (error || !data) return NextResponse.json({ error: 'Message could not be sent. Please retry.' }, { status: 500 })
  return NextResponse.json({ message: data }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
}
