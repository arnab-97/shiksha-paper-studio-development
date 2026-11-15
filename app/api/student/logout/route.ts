import { NextResponse } from 'next/server'
import { clearStudentSession } from '@/lib/student-session'

export async function POST(request: Request) {
  await clearStudentSession()
  return NextResponse.redirect(new URL('/student/login', request.url), { status: 303, headers: { 'Cache-Control': 'no-store' } })
}
