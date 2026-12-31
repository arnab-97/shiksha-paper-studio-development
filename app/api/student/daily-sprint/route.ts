import { NextResponse } from 'next/server'
import { getStudentSprintView, recordSprintIntegrityEvent, recoverStudentSprintRewards, SprintError, submitStudentSprint } from '@/lib/daily-sprint'
import { getStudentSession } from '@/lib/student-session'
import { createAdminClient } from '@/lib/supabase/admin'

export const maxDuration = 120

const headers = { 'Cache-Control': 'private, no-store' }

async function activeStudent() {
  const session = await getStudentSession()
  if (!session) return null
  const admin = createAdminClient()
  const { data, error } = await admin.from('students').select('id,owner_id,class_level').eq('id', session.studentId).eq('is_active', true).maybeSingle()
  return !error && data ? { admin, studentId: data.id as string, ownerId: data.owner_id as string, classLevel: data.class_level as number } : null
}

function foreign(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  return Boolean(site && site !== 'same-origin')
}

async function readObject(request: Request): Promise<Record<string, unknown> | null> {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json' || !request.body) return null
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let input = ''
  let bytes = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > 32_768) { await reader.cancel(); return null }
      input += decoder.decode(value, { stream: true })
    }
    const parsed: unknown = JSON.parse(input + decoder.decode())
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null
  } catch { return null }
}

export async function GET() {
  const access = await activeStudent()
  if (!access) return NextResponse.json({ error: 'Sign in required.' }, { status: 401, headers })
  try {
    const view = await getStudentSprintView(access.admin, { id: access.studentId, owner_id: access.ownerId, class_level: access.classLevel })
    return NextResponse.json(view, { headers })
  } catch (error) {
    if (error instanceof SprintError) return NextResponse.json({ error: error.message }, { status: error.status, headers })
    return NextResponse.json({ error: 'Today’s Daily Sprint could not be prepared. Please try again.' }, { status: 503, headers })
  }
}

export async function POST(request: Request) {
  if (foreign(request)) return NextResponse.json({ error: 'Forbidden.' }, { status: 403, headers })
  const access = await activeStudent()
  if (!access) return NextResponse.json({ error: 'Sign in required.' }, { status: 401, headers })
  const body = await readObject(request)
  if (!body) return NextResponse.json({ error: 'Choose a valid Daily Sprint action.' }, { status: 400, headers })
  try {
    if (body.action === 'recover-rewards') {
      const recovered = await recoverStudentSprintRewards(access.admin, { studentId: access.studentId, ownerId: access.ownerId })
      return NextResponse.json(recovered, { headers })
    }
    if (typeof body.setId !== 'string') return NextResponse.json({ error: 'Choose today’s Daily Sprint.' }, { status: 400, headers })
    if (body.action === 'integrity') {
      const ok = await recordSprintIntegrityEvent(access.admin, { studentId: access.studentId, ownerId: access.ownerId, setId: body.setId, kind: typeof body.kind === 'string' ? body.kind : '', detail: typeof body.detail === 'string' ? body.detail : undefined })
      return NextResponse.json({ ok }, { headers })
    }
    const answers: Record<string, number> = {}
    if (body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers)) {
      for (const [key, value] of Object.entries(body.answers as Record<string, unknown>).slice(0, 20)) {
        if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 3) answers[key] = value
      }
    }
    const integrityEvents = Array.isArray(body.integrityEvents)
      ? body.integrityEvents.slice(0, 40).flatMap(entry => entry && typeof entry === 'object' && typeof (entry as { kind?: unknown }).kind === 'string'
        ? [{ kind: (entry as { kind: string }).kind, detail: typeof (entry as { detail?: unknown }).detail === 'string' ? (entry as { detail: string }).detail : undefined }]
        : [])
      : []
    const result = await submitStudentSprint(access.admin, { studentId: access.studentId, ownerId: access.ownerId, classLevel: access.classLevel, setId: body.setId, answers, integrityEvents })
    return NextResponse.json(result, { headers })
  } catch (error) {
    if (error instanceof SprintError) return NextResponse.json({ error: error.message }, { status: error.status, headers })
    return NextResponse.json({ error: 'Daily Sprint could not be submitted. Please try again.' }, { status: 503, headers })
  }
}
