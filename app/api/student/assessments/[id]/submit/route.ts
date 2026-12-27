import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { awardStudentActivityReward } from '@/lib/rewards'
import { getStudentSession } from '@/lib/student-session'

const headers = { 'Cache-Control': 'private, no-store' }

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getStudentSession()
  if (!session) return NextResponse.json({ error: 'Sign in required.' }, { status: 401, headers })
  const { id } = await context.params
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: 'Assessment not found.' }, { status: 404, headers })

  const admin = createAdminClient()
  const { data, error } = await admin.rpc('finalize_student_exam', { p_assessment_id: id, p_student_id: session.studentId })
  if (data?.error === 'not_found') return NextResponse.json({ error: 'Assessment not found.' }, { status: 404, headers })
  if (data?.error === 'closed') return NextResponse.json({ error: 'This assessment is not accepting submissions.' }, { status: 409, headers })
  if (error || !data?.attemptId || !data?.ownerId) return NextResponse.json({ error: 'Your submission could not be finalized. Please try again.' }, { status: 500, headers })

  try {
    await awardStudentActivityReward(admin, { studentId: session.studentId, ownerId: data.ownerId, eventType: 'exam-submitted', sourceId: data.attemptId })
  } catch {
    return NextResponse.json({ error: 'Your assessment was submitted, but its study reward could not be recorded. Retry submission to try again.' }, { status: 503, headers })
  }
  return NextResponse.json(data.alreadySubmitted ? { submitted: true, alreadySubmitted: true } : { submitted: true, needsManualGrading: data.needsManualGrading }, { headers })
}
