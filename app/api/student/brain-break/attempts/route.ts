import { randomInt } from 'node:crypto'
import { z } from 'zod'
import { levelsById } from '@/lib/brain-break/catalog'
import { maxActions, replay } from '@/lib/brain-break/engine'
import { newYear2027, type Receipt } from '@/lib/brain-break/types'
import { getStudentSession } from '@/lib/student-session'
import { createAdminClient } from '@/lib/supabase/admin'

const cap = 56 * 1024
const headers = { 'Cache-Control': 'private, no-store' }
const id = z.string().regex(/^(riddle|pattern|memory)-(?:0[1-9]|[1-4][0-9]|50|ny-(?:0[1-9]|10))$/)
const action = z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('guess'), value: z.string().trim().min(1).max(80) }), z.strictObject({ kind: z.literal('hint') }), z.strictObject({ kind: z.literal('flip'), index: z.number().int().min(0).max(23) })])
const input = z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('start'), levelId: id }), z.strictObject({ kind: z.literal('skip'), levelId: id }), z.strictObject({ kind: z.literal('finish'), attemptId: z.uuid(), actions: z.array(action).min(1).max(maxActions) })])

function json(body: unknown, status = 200) { return Response.json(body, { status, headers }) }
const unavailable = () => json({ error: 'Study Desk rewards are temporarily unavailable.' }, 503)

async function readInput(request: Request) {
  if (!request.body || Number(request.headers.get('content-length') ?? 0) > cap) return { error: 413 } as const
  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let text = '', bytes = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > cap) { void reader.cancel().catch(() => {}); return { error: 413 } as const }
      text += decoder.decode(value, { stream: true })
    }
    const parsed = input.safeParse(JSON.parse(text + decoder.decode()))
    return parsed.success ? { data: parsed.data } : { error: 400 } as const
  } catch { return { error: 400 } as const }
}

export async function POST(request: Request) {
  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite && fetchSite !== 'same-origin') return json({ error: 'Forbidden.' }, 403)
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return json({ error: 'Invalid request format.' }, 415)
  try {
    const session = await getStudentSession()
    if (!session) return json({ error: 'Sign in required.' }, 401)
    const parsed = await readInput(request)
    if (!parsed.data) return json({ error: 'Invalid attempt request.' }, parsed.error)
    const body = parsed.data
    const admin = createAdminClient()
    const { data: student, error: accessError } = await admin.from('students').select('id,owner_id').eq('id', session.studentId).eq('is_active', true).maybeSingle()
    if (accessError) return unavailable()
    if (!student) return json({ error: 'Sign in required.' }, 401)
    const actor = { p_student: student.id, p_owner: student.owner_id }
    if (body.kind === 'start' || body.kind === 'skip') {
      const level = levelsById.get(body.levelId)
      if (!level || (level.pack === 'ny2027' && !newYear2027(Date.now()))) return json({ error: 'This level is not available for rewards.' }, 409)
      const args = { ...actor, p_game: level.game, p_chapter: level.chapter, p_position: (level.number - 1) % 10 + 1 }
      if (body.kind === 'skip') {
        const { data, error } = await admin.rpc('brain_break_skip', args)
        return error ? unavailable() : data ? json({ skipped: true }) : json({ error: 'This level cannot be skipped for credit.' }, 409)
      }
      const { data, error } = await admin.rpc('brain_break_start', { ...args, p_seed: randomInt(0x100000000) })
      if (error || !data) return unavailable()
      if (data.error) return json({ error: 'This level is not available for rewards right now.' }, data.error === 'limited' ? 429 : data.error === 'forbidden' ? 403 : 409)
      return json({ attempt: { id: data.id, seed: data.seed, startedAt: Date.parse(data.startedAt) } })
    }
    const { data: attempt, error: attemptError } = await admin.from('brain_break_attempts').select('level_id,seed,started_at,finished_at').eq('id', body.attemptId).eq('student_id', student.id).eq('owner_id', student.owner_id).maybeSingle()
    if (attemptError) return unavailable()
    if (!attempt) return json({ error: 'Attempt not found.' }, 404)
    const level = levelsById.get(attempt.level_id)
    if (!level) return json({ error: 'This attempt is no longer supported.' }, 409)
    const elapsed = Date.now() - Date.parse(attempt.started_at)
    if (!attempt.finished_at && (!Number.isFinite(elapsed) || elapsed >= 1800000 || (level.pack === 'ny2027' && !newYear2027(Date.now())))) return json({ error: 'This attempt has expired.' }, 409)
    const stats = attempt.finished_at ? null : replay(level, attempt.seed, body.actions, elapsed)
    if (!attempt.finished_at && (!stats || elapsed < 200 + body.actions.length * 30)) return json({ error: 'This attempt could not be verified.' }, 422)
    const { data, error } = await admin.rpc('brain_break_finish', { ...actor, p_attempt: body.attemptId, p_game: level.game, p_chapter: level.chapter, p_position: (level.number - 1) % 10 + 1, p_tier: stats?.stars ?? 1 })
    if (error || !data) return unavailable()
    if (data.error) return json({ error: 'This attempt is no longer eligible for rewards.' }, data.error === 'forbidden' ? 403 : 409)
    return json({ receipt: { kind: data.kind, xp: data.xp, stars: data.stars } satisfies Receipt })
  } catch { return unavailable() }
}
