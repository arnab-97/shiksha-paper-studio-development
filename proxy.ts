import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/proxy'
import { COOKIE_NAME, renewedStudentToken, studentSessionCookieOptions, verifyStudentToken } from '@/lib/student-session'

function isStudentRequest(pathname: string) {
  return pathname === '/student' || pathname.startsWith('/student/') || pathname.startsWith('/api/student/')
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  // Study Desk authenticates with its own signed student cookie, so skip the
  // Supabase Auth round trip on student pages and APIs. This removes a network
  // call from every navigation and API request in the PWA.
  const response = isStudentRequest(pathname) ? NextResponse.next({ request }) : await updateSession(request)
  const skipCookie = pathname === '/api/student/logout' || pathname === '/api/student/login'
  const token = request.cookies.get(COOKIE_NAME)?.value
  if (!skipCookie && token) {
    const renewed = renewedStudentToken(token)
    if (renewed) {
      response.cookies.set(COOKIE_NAME, renewed.token, studentSessionCookieOptions(renewed.maxAge))
    } else {
      const session = verifyStudentToken(token)
      if (session) {
        const remaining = session.expiresAt - Math.floor(Date.now() / 1000)
        // Re-issue the existing token with SameSite=Lax so sessions created
        // before this change are upgraded and the PWA sends them on launch.
        response.cookies.set(COOKIE_NAME, token, studentSessionCookieOptions(remaining))
      }
    }
  }
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|student/(?:sw\\.js|manifest\\.webmanifest)$|\\.well-known/workflow|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
