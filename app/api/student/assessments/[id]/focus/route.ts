import { NextResponse } from 'next/server'
import { getActiveStudentAssessment } from '@/lib/student-assessment-access'

const headers = { 'Cache-Control': 'private, no-store' }

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite && fetchSite !== 'same-origin') return NextResponse.json({ error: 'Forbidden.' }, { status: 403, headers })
  const { id } = await context.params
  const access = await getActiveStudentAssessment(id)
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status, headers })
  const { data, error } = await access.admin.rpc('record_student_exam_focus', { p_attempt: access.attempt.id, p_student: access.studentId })
  if (error) return NextResponse.json({ error: 'Focus event could not be recorded.' }, { status: 500, headers })
  return NextResponse.json({ count: data }, { headers })
}
