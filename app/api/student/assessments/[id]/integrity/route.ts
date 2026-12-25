import { NextResponse } from 'next/server'
import { getActiveStudentAssessment } from '@/lib/student-assessment-access'
import { isIntegrityKind, recordIntegrityEvent } from '@/lib/exam-integrity'

const headers = { 'Cache-Control': 'private, no-store' }

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite && fetchSite !== 'same-origin') return NextResponse.json({ error: 'Forbidden.' }, { status: 403, headers })
  const { id } = await context.params
  const access = await getActiveStudentAssessment(id)
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status, headers })
  let body: unknown
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid integrity event.' }, { status: 400, headers }) }
  const entry = body && typeof body === 'object' ? body as { kind?: unknown; detail?: unknown } : {}
  if (!isIntegrityKind(entry.kind)) return NextResponse.json({ error: 'Unknown integrity event.' }, { status: 400, headers })
  const ok = await recordIntegrityEvent(access.admin, {
    ownerId: access.assessment.owner_id,
    studentId: access.studentId,
    assessmentId: id,
    kind: entry.kind,
    detail: typeof entry.detail === 'string' ? entry.detail : null,
  })
  return NextResponse.json({ ok }, { status: ok ? 200 : 503, headers })
}
