import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { clearAt, gameDoor } from './collision.ts'
import type { Player, Point } from './types.ts'
import { unlocated, type World } from './world.ts'

const receipt = z.string().max(384)
export const contextSchema = z.object({
  activeSession: z.uuid().optional(),
  location: z
    .object({
      position: z.tuple([z.number(), z.number().min(0).max(1.5), z.number()]),
      zone: z.enum(['courtyard', 'game_zone']),
      proof: receipt,
    })
    .optional(),
  proofs: z.array(receipt).max(100).default([]),
})
type Receipt = Pick<Player, 'userId' | 'position' | 'zone' | 'sessionId' | 'seatVersion'> & { at: number }
function mac(value: string) {
  return createHmac('sha256', process.env.SUPABASE_JWT_SECRET!)
    .update('playground-position:' + value)
    .digest('base64url')
}
function verify(value: string): Receipt | undefined {
  const [body, tag] = value.split('.')
  if (!body || !tag || !process.env.SUPABASE_JWT_SECRET) return
  const expected = Buffer.from(mac(body)),
    given = Buffer.from(tag)
  if (expected.length === given.length && timingSafeEqual(expected, given))
    return JSON.parse(Buffer.from(body, 'base64url').toString())
}
// Overlay verified positions for this request only. Persist seat transitions, not walking trails.
export function locate(world: World, me: string, ctx: z.infer<typeof contextSchema>, now: number) {
  const receipts = new Map<string, Receipt>()
  for (const raw of ctx.proofs) {
    const r = verify(raw)
    if (r && now - r.at < 5000) receipts.set(r.userId, r)
  }
  const prior = new Map<Player, Pick<Player, 'position' | 'zone'>>()
  for (const p of world.players) {
    if (p.seatId) continue
    prior.set(p, { position: p.position, zone: p.zone })
    if (p.userId !== me) {
      const r = receipts.get(p.userId)
      if (r && r.sessionId === p.sessionId && r.seatVersion === p.seatVersion)
        Object.assign(p, { position: r.position, zone: r.zone })
      else unlocated.add(p)
    } else if (ctx.location) {
      const { zone, position, proof } = ctx.location,
        prev = verify(proof)
      const base =
        prev && prev.userId === me && prev.sessionId === p.sessionId && prev.seatVersion === p.seatVersion
          ? prev
          : { ...p, at: p.movedAt ?? p.updatedAt }
      const origin: Point = (base.zone ?? 'courtyard') === zone ? base.position : zone === 'game_zone' ? [0, 0, 9] : gameDoor
      const budget = 1.5 + Math.max(0, now - base.at) * 0.008
      if (
        clearAt(position[0], position[2], world.groups, zone) &&
        Math.hypot(position[0] - origin[0], position[2] - origin[2]) <= budget
      )
        Object.assign(p, { position, zone })
      else Object.assign(p, { position: base.position, zone: base.zone })
    }
  }
  return {
    restore: (p: Player) => (!p.seatId && prior.has(p) ? { ...p, ...prior.get(p) } : p),
    proof: () => {
      const p = world.players.find((p) => p.userId === me)
      if (!p || !process.env.SUPABASE_JWT_SECRET) return
      const { userId, position, zone, sessionId, seatVersion } = p
      const body = Buffer.from(JSON.stringify({ userId, position, zone, sessionId, seatVersion, at: now })).toString(
        'base64url'
      )
      return body + '.' + mac(body)
    },
  }
}
