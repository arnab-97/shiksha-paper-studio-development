import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'

export async function GET() {
  const session = await getStudentSession()
  if (!session) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const admin = createAdminClient()
  const [{ data: student }, { data: assignments, error }] = await Promise.all([
    admin.from('students').select('id,owner_id,full_name,is_active').eq('id', session.studentId).maybeSingle(), 
    admin.from('assessment_assignments').select('assessment_id').eq('student_id', session.studentId),
  ])
  if (!student?.is_active) return NextResponse.json({ error: 'Student account is inactive.' }, { status: 403 })
  if (error || !assignments?.length) return NextResponse.json({ student: { name: student.full_name }, assessments: [] }, { headers: { 'Cache-Control': 'no-store' } })

  const ids = assignments.map(item => item.assessment_id)
  const { data: assessments } = await admin.from('assessments').select('id,title,paper_id,owner_id,status,starts_at,ends_at,access_code_expires_at,results_released').in('id', ids).eq('owner_id', student.owner_id) .in('status', ['live', 'scheduled', 'closed']).order('created_at', { ascending: false })
  const paperIds = [...new Set((assessments ?? []).map(item => item.paper_id))]
  const [{ data: papers }, { data: attempts }] = await Promise.all([
    paperIds.length ? admin.from('question_papers').select('id,owner_id,subject,class_level,duration_minutes,total_marks').in('id', paperIds).eq('owner_id', student.owner_id) : Promise.resolve({ data: [] as { id: string; subject: string; class_level: number; duration_minutes: number; total_marks: number }[] }),
    admin.from('student_attempts').select('id,assessment_id,status,score,started_at,submitted_at').eq('student_id', session.studentId),
  ])
  const now = Date.now()
  const paperById = new Map((papers ?? []).map(paper => [paper.id, paper]))
  const attemptById = new Map((attempts ?? []).map(attempt => [attempt.assessment_id, attempt]))
  const ownedAssessments = (assessments ?? []).filter(item => paperById.has(item.paper_id))
  const available = ownedAssessments.filter(item => {
    const attempt = attemptById.get(item.id)
    if (attempt?.status === 'in_progress') return true
    const canStart = item.status === 'live' || (item.status === 'scheduled' && item.starts_at && new Date(item.starts_at).getTime() <= now)
    if (!canStart) return false
    if (item.starts_at && new Date(item.starts_at).getTime() > now) return false
    if (item.ends_at && new Date(item.ends_at).getTime() <= now) return false
    if (item.access_code_expires_at && new Date(item.access_code_expires_at).getTime() <= now) return false
    return true
  }).map(({ owner_id, ...item }) => {
    const paper = paperById.get(item.paper_id)
    const safePaper = paper ? { subject: paper.subject, class_level: paper.class_level, duration_minutes: paper.duration_minutes, total_marks: paper.total_marks } : null
    return { ...item, paper: safePaper, attempt: attemptById.get(item.id) ?? null }
  })

  return NextResponse.json({ student: { name: student.full_name }, assessments: available }, { headers: { 'Cache-Control': 'no-store' } })
}
