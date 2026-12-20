import { NextResponse } from 'next/server'
import { clearStudentSession, getStudentSession } from '@/lib/student-session'
import { removeDeviceAlerts } from '@/lib/student-push-device'

export async function POST(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin' && site !== 'none') return NextResponse.json({ error: 'Forbidden.' }, { status: 403 })
  const session = await getStudentSession()
  if (session) await removeDeviceAlerts(session.studentId, 'own').catch(() => console.error('Could not unlink alerts during student sign-out.'))
  await clearStudentSession()
  return NextResponse.redirect(new URL('/student/login?signedOut=1', request.url), { status: 303, headers: { 'Cache-Control': 'no-store' } })
}
