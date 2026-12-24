import 'server-only'

import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

export const COOKIE_NAME = 'shiksha_student_session'
const SESSION_SECONDS = 60 * 60 * 24 * 30
const RENEW_AFTER_SECONDS = 60 * 60 * 24

function signingKey() {
  const secret = process.env.SUPABASE_JWT_SECRET
  if (!secret) throw new Error('Student session signing secret is not configured.')
  return createHmac('sha256', secret).update('student-session-v1').digest()
}

export function createStudentToken(studentId: string) {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_SECONDS
  const payload = `${studentId}.${expiresAt}`
  const signature = createHmac('sha256', signingKey()).update(payload).digest('base64url')
  return { token: `${payload}.${signature}`, maxAge: SESSION_SECONDS }
}

export function verifyStudentToken(token: string | undefined) {
  if (!token) return null
  const [studentId, expiresText, signature, extra] = token.split('.')
  if (!studentId || !expiresText || !signature || extra || !/^[0-9a-f-]{36}$/i.test(studentId)) return null
  const expiresAt = Number(expiresText)
  if (!Number.isInteger(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) return null
  const payload = `${studentId}.${expiresAt}`
  const expected = createHmac('sha256', signingKey()).update(payload).digest()
  let supplied: Buffer
  try { supplied = Buffer.from(signature, 'base64url') } catch { return null }
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null
  return { studentId, expiresAt }
}

export async function getStudentSession() {
  const jar = await cookies()
  return verifyStudentToken(jar.get(COOKIE_NAME)?.value)
}

export function studentSessionCookieOptions(maxAge: number) {
  // Lax (not Strict) so the first launch from an installed Study Desk PWA
  // still sends the session cookie on its top-level GET navigation.
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  }
}

export async function setStudentSession(token: string, maxAge: number) {
  const jar = await cookies()
  jar.set(COOKIE_NAME, token, studentSessionCookieOptions(maxAge))
}

export function renewedStudentToken(token: string | undefined) {
  const session = verifyStudentToken(token)
  if (!session) return null
  const remaining = session.expiresAt - Math.floor(Date.now() / 1000)
  if (remaining > SESSION_SECONDS - RENEW_AFTER_SECONDS) return null
  return createStudentToken(session.studentId)
}

export async function clearStudentSession() {
  const jar = await cookies()
  jar.set(COOKIE_NAME, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 0 })
}
