import { createHash, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createStudentToken, setStudentSession } from '@/lib/student-session'
import { removeDeviceAlerts } from '@/lib/student-push-device'

const scrypt = promisify(scryptCallback)
const attempts = new Map<string, { count: number; startedAt: number }>()

function allowed(identifier: string) {
  const now = Date.now()
  if (attempts.size > 10_000) {
    for (const [key, entry] of attempts) if (now - entry.startedAt > 15 * 60_000) attempts.delete(key)
  }
  const previous = attempts.get(identifier)
  if (!previous || now - previous.startedAt > 15 * 60_000) {
    attempts.set(identifier, { count: 1, startedAt: now })
    return true
  }
  if (previous.count >= 8) return false
  previous.count += 1
  return true
}

async function verifyPassword(password: string, stored: string) {
  const [algorithm, salt, key] = stored.split(':')
  if (algorithm !== 'scrypt' || !salt || !key || !/^[0-9a-f]{32}$/i.test(salt) || !/^[0-9a-f]{128}$/i.test(key)) return false
  const derived = await scrypt(password, salt, 64) as Buffer
  return timingSafeEqual(derived, Buffer.from(key, 'hex'))
}

export async function POST(request: Request) {
  let body: { studentId?: unknown; password?: unknown }
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Enter your student ID and password.' }, { status: 400 }) }
  const studentId = typeof body.studentId === 'string' ? body.studentId.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!/^[A-Za-z0-9_-]{2,40}$/.test(studentId) || password.length < 1 || password.length > 256) return NextResponse.json({ error: 'Invalid student ID or password.' }, { status: 400 })

  const identifier = createHash('sha256').update(studentId.toLowerCase()).digest('hex')
  if (!allowed(identifier)) return NextResponse.json({ error: 'Too many sign-in attempts. Try again in 15 minutes.' }, { status: 429 })

  const admin = createAdminClient()
  const { data: candidates, error } = await admin.from('students').select('id,student_id,password_hash,is_active').eq('student_id', studentId).limit(2)
  if (error || !candidates || candidates.length !== 1) return NextResponse.json({ error: 'Invalid student ID or password.' }, { status: 401 })
  const student = candidates[0]
  if (!student.is_active || !(await verifyPassword(password, student.password_hash))) return NextResponse.json({ error: 'Invalid student ID or password.' }, { status: 401 })

  attempts.delete(identifier)
  await removeDeviceAlerts(student.id, 'other').catch(() => console.error('Could not unlink the previous student’s device alerts.'))
  const session = createStudentToken(student.id)
  await setStudentSession(session.token, session.maxAge)
  return NextResponse.json({ success: true }, { headers: { 'Cache-Control': 'no-store' } })
}
