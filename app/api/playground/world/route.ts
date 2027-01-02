import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { checkPlaygroundAccess, playgroundProfile, playgroundStudent } from '@/lib/playground/access'
import { createAdminClient } from '@/lib/supabase/admin'
import { leaveSession, maintain, mutate, newWorld, snapshot, WorldError, type World } from '@/lib/playground/world'
import { bounds } from '@/lib/playground/collision'
import { emotes } from '@/lib/playground/style'
import { roomCodePattern, type Action } from '@/lib/playground/types'
import { confirmedDeparture, playgroundChannel } from '@/lib/playground/realtime'

const headers = { 'Cache-Control': 'private, no-store' }
const reply = (body: object, status = 200) => Response.json(body, { status, headers })
const id = z.uuid()
const game = z.enum(['quiz', 'arena'])
const shade = z.number().int().min(0).max(5)
const stylePrefs = z.strictObject({
  haircut: z.number().int().min(0).max(2),
  hair: shade,
  accent: shade,
  backpack: shade,
  cap: z.boolean(),
  scarf: z.boolean(),
  glasses: z.boolean(),
  bow: z.boolean(),
})
import { contextSchema, locate } from '@/lib/playground/proximity'
const schema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('check') }),
  z.strictObject({ kind: z.literal('heartbeat'), sessionId: id }),
  z.strictObject({
    kind: z.literal('move'),
    position: z.tuple([
      z.number().min(-bounds).max(bounds),
      z.number().min(0).max(1.5),
      z.number().min(-bounds).max(bounds),
    ]),
    rotationY: z.number().min(-10).max(10),
    animState: z.enum(['idle', 'walk', 'run', 'jump', 'sit', 'wave']),
    stylePrefs: stylePrefs.optional(),
    emote: z.enum(emotes).nullable().optional(),
    emoteAt: z.number().int().nonnegative().optional(),
  }),
  z.strictObject({
    kind: z.literal('takeSeat'),
    seatId: z.string().min(1).max(96),
    claimedAt: z.number().int().nonnegative(),
  }),
  z.strictObject({ kind: z.literal('standUp') }),
  z.strictObject({ kind: z.literal('confirmLeave'), peerId: id, sessionId: id.optional() }),
  z.strictObject({ kind: z.literal('leaveWorld'), sessionId: id }),
  z.strictObject({
    kind: z.literal('chat'),
    text: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .regex(/^[^\p{Cc}]*$/u),
    groupId: id.nullable(),
  }),
  z.strictObject({
    kind: z.literal('createGroup'),
    name: z
      .string()
      .trim()
      .min(2)
      .max(32)
      .regex(/^[^\p{Cc}]*$/u),
    topic: z
      .string()
      .trim()
      .max(45)
      .regex(/^[^\p{Cc}]*$/u),
    seats: z.number().int().min(4).max(6),
  }),
  z.strictObject({ kind: z.literal('requestGroup'), groupId: id, fromDrawer: z.boolean().optional() }),
  z.strictObject({ kind: z.enum(['disbandGroup', 'leaveGroup', 'seat', 'stand']), groupId: id }),
  z.strictObject({ kind: z.enum(['approveGroup', 'declineGroup', 'kick']), groupId: id, target: id }),
  z.strictObject({ kind: z.enum(['friendRequest', 'friendAccept', 'friendDecline', 'mute', 'report']), target: id }),
  z.strictObject({ kind: z.literal('createMatch'), game, target: id.nullable() }),
  z.strictObject({ kind: z.literal('joinMatch'), code: z.string().trim().toUpperCase().regex(roomCodePattern) }),
  z.strictObject({ kind: z.literal('inviteMatch'), matchId: id, target: id }),
  z.strictObject({ kind: z.literal('playMatch'), matchId: id, value: z.number().int().min(0).max(8) }),
  z.strictObject({ kind: z.enum(['rematch', 'leaveMatch']), matchId: id }),
  z.strictObject({ kind: z.literal('joinWorld'), sessionId: id.optional() }),
])

async function readAction(request: Request) {
  if (!request.body || Number(request.headers.get('content-length') ?? 0) > 45000) return null
  const reader = request.body.getReader(),
    decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0,
    text = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > 45000) {
        void reader.cancel().catch(() => {})
        return null
      }
      text += decoder.decode(value, { stream: true })
    }
    const raw = JSON.parse(text + decoder.decode())
    const result = schema.safeParse(raw?.input ?? raw),
      context = contextSchema.safeParse(raw)
    return result.success && context.success ? { input: result.data, context: context.data } : null
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }
}

async function handle(
  action: Action | null,
  writes: boolean,
  sessionId?: string,
  context: z.infer<typeof contextSchema> = { proofs: [] }
) {
  let operation = 'verify your student session'
  try {
    const actor = await playgroundStudent()
    if (!actor) return reply({ error: 'Student sign-in required.' }, 401)
    operation = 'check your playground access'
    const gate = await checkPlaygroundAccess(actor.id)
    if (!gate.allowed) return reply({ gate, error: 'Playground is locked.' }, 403)
    operation = 'load the class roster'
    const admin = createAdminClient()
    const rosterResponse = await admin
      .from('students')
      .select('id,full_name')
      .eq('owner_id', actor.ownerId)
      .eq('class_level', actor.classLevel)
      .eq('is_active', true)
      .limit(500)
    if (rosterResponse.error) throw rosterResponse.error
    const roster = (rosterResponse.data ?? []).map((person) => ({
      userId: String(person.id),
      displayName: String(person.full_name),
    }))
    const args = { p_student: actor.id, p_owner: actor.ownerId, p_class: actor.classLevel }
    let profile = null
    let slotLimit: number | undefined
    let verified = false
    let departedSession: string | undefined
    for (let attempt = 0; attempt < 4; attempt++) {
      operation = 'read your class courtyard'
      const { data: entry, error } = await admin.rpc('playground_read_room', args)
      if (error) throw error
      if (!entry) return reply({ error: 'Playground access changed. Check your Study Desk.' }, 403)
      const world = (entry.state && Array.isArray(entry.state.players) ? entry.state : newWorld()) as World
      const now = Date.now()
      maintain(world, now)
      const active = world.players.find((p) => p.userId === actor.id)
      if (context.activeSession && active?.sessionId !== context.activeSession)
        return reply({ error: 'Courtyard session expired.', expired: true }, 409)
      if (action?.kind === 'leaveWorld' && active?.sessionId !== action.sessionId)
        return reply({ left: true })
      if (action?.kind === 'confirmLeave') {
        const peer = world.players.find((p) => p.userId === action.peerId)
        if (
          attempt === 0 &&
          peer &&
          peer.userId !== actor.id &&
          (action.sessionId ? action.sessionId === peer.sessionId : peer.seatId)
        ) {
          // A whole room can go offline at once. On the next join, recheck any
          // leftover chair against Presence before clearing the previous session.
          departedSession = peer.sessionId
          const { data: room } = await admin
            .from('playground_rooms')
            .select('channel_id')
            .eq('owner_id', actor.ownerId)
            .eq('class_level', actor.classLevel)
            .maybeSingle()
          const ticket = room && playgroundChannel('playground:' + room.channel_id)
          if (ticket) verified = await confirmedDeparture(ticket, actor.id, action.peerId)
        }
        if (!verified || !peer || peer.sessionId !== departedSession)
          return reply({ revision: entry.revision, snapshot: snapshot(world, roster, actor.id, now) })
        leaveSession(world, action.peerId, departedSession, true)
      }
      const positions = locate(world, actor.id, context, now)
      if (!writes)
        return reply({
          proof: positions.proof(),
          revision: entry.revision,
          snapshot: snapshot(world, roster, actor.id, now),
        })
      operation = 'load your playground profile'
      const current =
        action?.kind === 'move' ? world.players.find((player) => player.userId === actor.id && 'petType' in player) : null
      const source = current ?? (profile ??= await playgroundProfile(actor))
      const previousSeats = new Map(world.players.map((p) => [p.userId, p.seatId]))
      mutate(
        world,
        {
          userId: actor.id,
          displayName: actor.name,
          gender: source.gender,
          level: source.level,
          petType: source.petType,
          petNickname: source.petNickname,
        },
        roster,
        action,
        now,
        randomUUID,
        false,
        slotLimit
      )
      // A delayed Broadcast must not undo a committed seat handoff, kick or disband.
      for (const player of world.players) {
        if ((previousSeats.get(player.userId) ?? null) !== (player.seatId ?? null))
          player.seatVersion = Number(entry.revision) + 1
      }
      operation =
        action?.kind === 'createGroup'
          ? 'save your group'
          : action?.kind === 'createMatch'
            ? 'host your game'
            : 'save the courtyard update'
      if (sessionId) {
        const joining = world.players.find((player) => player.userId === actor.id)
        if (joining) joining.sessionId = sessionId
      }
      // The deployed SQL mirrors petId into a legacy column that accepts dog, not puppy.
      const players = world.players
        .map(positions.restore)
        .map((player) =>
          player.userId === actor.id ? { ...player, petId: player.petType === 'puppy' ? 'dog' : player.petType } : player
        )
      const result = await admin.rpc('playground_commit_room', {
        ...args,
        p_revision: entry.revision,
        p_state: { ...world, players },
      })
      // Legacy mirrors limit the slot column to 0–7. Retry using those slots only.
      if (
        result.error?.code === '23514' &&
        action?.kind === 'createGroup' &&
        !slotLimit &&
        result.error.message.includes('slot')
      ) {
        slotLimit = 8
        continue
      }
      if (
        result.error?.code === '23505' &&
        action?.kind === 'createGroup' &&
        result.error.message.includes('playground_groups_admin_id_key')
      ) {
        return reply({ error: 'You already host a table. Open My group to manage or disband it.' }, 409)
      }
      if (result.error) throw result.error
      if (result.data === 'locked') return reply({ error: 'Playground access changed. Check your Study Desk.' }, 403)
      if (typeof result.data === 'string' && result.data.startsWith('playground:'))
        return reply({
          proof: positions.proof(),
          revision: Number(entry.revision) + 1,
          snapshot: snapshot(world, roster, actor.id, now),
          ...(action ? {} : { channel: playgroundChannel(result.data) }),
        })
    }
    return reply({ error: 'The courtyard is busy. Try again in a moment.' }, 409)
  } catch (error) {
    if (error instanceof WorldError) return reply({ error: error.message }, 409)
    const reference = randomUUID().slice(0, 8)
    console.error('[playground/world]', { reference, operation, action: action?.kind, error })
    const code =
      typeof error === 'object' &&
      error &&
      'code' in error &&
      typeof error.code === 'string' &&
      /^[A-Z0-9]{5,8}$/.test(error.code)
        ? error.code
        : null
    const reason =
      code === 'PGRST202' || code === '42P01'
        ? 'The courtyard database migration is missing or has not been loaded.'
        : code === '42501'
          ? 'The courtyard database denied access.'
          : `Could not ${operation}.`
    return reply({ error: `${reason} (${code ? `${code} · ` : ''}ref ${reference})` }, 503)
  }
}
export function GET() {
  return handle(null, false)
}
export async function POST(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin') return reply({ error: 'Forbidden.' }, 403)
  if (request.headers.get('content-type')?.split(';', 1)[0].trim() !== 'application/json')
    return reply({ error: 'Use JSON.' }, 415)
  const parsed = await readAction(request)
  if (!parsed || parsed.input.kind === 'move') return reply({ error: 'Invalid courtyard action.' }, 400)
  const { input, context } = parsed
  if (input.kind === 'check') return handle(null, false, undefined, context)
  if (input.kind === 'heartbeat') return handle(null, true, undefined, { ...context, activeSession: input.sessionId })
  return handle(
    input.kind === 'joinWorld' ? null : input,
    true,
    input.kind === 'joinWorld' ? input.sessionId : undefined,
    context
  )
}
