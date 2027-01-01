import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { checkPlaygroundAccess, playgroundProfile, playgroundStudent } from '@/lib/playground/access'
import { createAdminClient } from '@/lib/supabase/admin'
import { maintain, mutate, newWorld, snapshot, WorldError, type World } from '@/lib/playground/world'
import type { Action } from '@/lib/playground/types'
import { playgroundChannel } from '@/lib/playground/realtime'

const headers = { 'Cache-Control': 'private, no-store' }
const reply = (body: object, status = 200) => Response.json(body, { status, headers })
const id = z.uuid()
const game = z.enum(['quiz', 'arena'])
const schema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('move'), position: z.tuple([z.number().min(-27).max(27), z.number().min(0).max(1.5), z.number().min(-27).max(27)]), rotationY: z.number().min(-10).max(10), animState: z.enum(['idle','walk','run','jump','sit','wave']) }),
  z.strictObject({ kind: z.literal('chat'), text: z.string().trim().min(1).max(200).regex(/^[^\p{Cc}]*$/u), groupId: id.nullable() }),
  z.strictObject({ kind: z.literal('createGroup'), name: z.string().trim().min(2).max(32).regex(/^[^\p{Cc}]*$/u), topic: z.string().trim().max(45).regex(/^[^\p{Cc}]*$/u), seats: z.number().int().min(4).max(6) }),
  z.strictObject({ kind: z.enum(['requestGroup','disbandGroup','leaveGroup','seat','stand']), groupId: id }),
  z.strictObject({ kind: z.enum(['approveGroup','declineGroup','kick']), groupId: id, target: id }),
  z.strictObject({ kind: z.enum(['friendRequest','friendAccept','friendDecline','mute','report']), target: id }),
  z.strictObject({ kind: z.literal('createMatch'), game, target: id.nullable() }),
  z.strictObject({ kind: z.literal('joinMatch'), code: z.string().regex(/^[A-F0-9]{8}$/) }),
  z.strictObject({ kind: z.literal('playMatch'), matchId: id, value: z.number().int().min(0).max(8) }),
  z.strictObject({ kind: z.enum(['rematch','leaveMatch']), matchId: id }),
  z.strictObject({ kind: z.literal('joinWorld') }),
])

async function readAction(request: Request) {
  if (!request.body || Number(request.headers.get('content-length') ?? 0) > 4096) return null
  const reader = request.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0, text = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > 4096) { void reader.cancel().catch(() => {}); return null }
      text += decoder.decode(value, { stream: true })
    }
    const result = schema.safeParse(JSON.parse(text + decoder.decode()))
    return result.success ? result.data : null
  } catch { return null }
  finally { reader.releaseLock() }
}

async function handle(action: Action | null, writes: boolean) {
  try {
    const actor = await playgroundStudent()
    if (!actor) return reply({ error: 'Student sign-in required.' }, 401)
    const gate = await checkPlaygroundAccess(actor.id)
    if (!gate.allowed) return reply({ gate, error: 'Playground is locked.' }, 403)
    const admin = createAdminClient()
    const rosterResponse = await admin.from('students').select('id,full_name').eq('owner_id', actor.ownerId).eq('class_level', actor.classLevel).eq('is_active', true).limit(500)
    if (rosterResponse.error) throw rosterResponse.error
    const roster = (rosterResponse.data ?? []).map(person => ({ userId: String(person.id), displayName: String(person.full_name) }))
    const args = { p_student: actor.id, p_owner: actor.ownerId, p_class: actor.classLevel }
    const profile = writes ? await playgroundProfile(actor) : null
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data: entry, error } = await admin.rpc('playground_read_room', args)
      if (error) throw error
      if (!entry) return reply({ error: 'Playground is locked.' }, 403)
      const world = (entry.state ?? newWorld()) as World
      const now = Date.now()
      maintain(world, now)
      if (!profile) return reply({ snapshot: snapshot(world, roster, actor.id, now) })
      mutate(world, profile, roster, action, now, randomUUID)
      const result = await admin.rpc('playground_commit_room', { ...args, p_revision: entry.revision, p_state: world })
      if (result.error) throw result.error
      if (result.data === 'locked') return reply({ error: 'Playground access changed. Check your Study Desk.' }, 403)
      if (typeof result.data === 'string' && result.data.startsWith('playground:')) return reply({ snapshot: snapshot(world, roster, actor.id, now), ...(action ? {} : { channel: playgroundChannel(actor.id, result.data) }) })
    }
    return reply({ error: 'The courtyard is busy. Try again in a moment.' }, 409)
  } catch (error) {
    if (error instanceof WorldError) return reply({ error: error.message }, 409)
    return reply({ error: 'The live courtyard is temporarily unavailable.' }, 503)
  }
}
export function GET() { return handle(null, false) }
export async function POST(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin') return reply({ error: 'Forbidden.' }, 403)
  if (request.headers.get('content-type')?.split(';', 1)[0].trim() !== 'application/json') return reply({ error: 'Use JSON.' }, 415)
  const input = await readAction(request)
  if (!input) return reply({ error: 'Invalid courtyard action.' }, 400)
  return handle(input.kind === 'joinWorld' ? null : input, true)
}
