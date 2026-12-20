import { updateSession } from '@/lib/supabase/proxy'
import { COOKIE_NAME, renewedStudentToken, studentSessionCookieOptions } from '@/lib/student-session'
import type { NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  const response = await updateSession(request)
  // A response that clears the student cookie must not be overwritten by renewal.
  const renewed = request.nextUrl.pathname === '/api/student/logout' || request.nextUrl.pathname === '/api/student/login'
    ? null : renewedStudentToken(request.cookies.get(COOKIE_NAME)?.value)
  if (renewed) response.cookies.set(COOKIE_NAME, renewed.token, studentSessionCookieOptions(renewed.maxAge))
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|student/(?:sw\\.js|manifest\\.webmanifest)$|\\.well-known/workflow|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
