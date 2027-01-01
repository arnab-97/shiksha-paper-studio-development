import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { botMove, playMatch } from './games'
import { distance, playerFromProfile, type Action, type Gate, type Player, type Profile, type Snapshot } from './types'
import { maintain, mutate, newWorld, snapshot } from './world'
import { slots } from './collision'

export interface PlaygroundRealtimeProvider {
  connect(emit: (snapshot: Snapshot) => void, locked: (gate?: Gate) => void, failure: (message: string) => void): () => void
  move(player: Player): void
  action(action: Action): Promise<void>
}

export class SupabasePlaygroundProvider implements PlaygroundRealtimeProvider {
  private emit: ((snapshot: Snapshot) => void) | null = null
  private locked: ((gate?: Gate) => void) | null = null
  private controller: AbortController | null = null
  private queue: Promise<unknown> = Promise.resolve()
  private moving = false
  private lastMove: Action | null = null
  private lastSent = 0
  private revision = 0
  private realtime: SupabaseClient | null = null
  private recheckAt = 0
  private reading = false
  private refresh: (() => void) | null = null

  private async subscribe(ticket: { topic: string; token: string }) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (!url || !key || this.controller?.signal.aborted) return
    try {
      if (this.realtime) { await this.realtime.realtime.setAuth(ticket.token); return }
      const client = createClient(url, key, { auth: { persistSession: false, detectSessionInUrl: false, autoRefreshToken: false }, accessToken: async () => ticket.token })
      this.realtime = client
      await client.realtime.setAuth(ticket.token)
      if (this.controller?.signal.aborted) return
      client.channel(ticket.topic, { config: { private: true, broadcast: { self: false } } }).on('broadcast', { event: 'changed' }, () => this.refresh?.()).subscribe()
    } catch { /* Authenticated snapshots remain available if Realtime is unavailable. */ }
  }

  private async request(body?: Action | { kind: 'joinWorld' }) {
    const order = ++this.revision, controller = this.controller
    if (!controller || controller.signal.aborted) return
    const res = await fetch('/api/playground/world', { ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}), cache: 'no-store', signal: controller.signal })
    const data = await res.json() as { error?: string; gate?: Gate; snapshot?: Snapshot; channel?: { topic: string; token: string } | null }
    if (controller.signal.aborted) return
    if (res.status === 401 || res.status === 403) this.locked?.(data.gate)
    if (!res.ok || !data.snapshot) throw new Error(data.error ?? 'Could not connect to the live courtyard.')
    if (order === this.revision) this.emit?.(data.snapshot)
    if (data.channel) { this.recheckAt = Date.now() + 450_000; void this.subscribe(data.channel) }
  }

  connect(emit: (value: Snapshot) => void, locked: (gate?: Gate) => void, failure: (message: string) => void) {
    this.emit = emit; this.locked = locked; this.controller = new AbortController()
    const onError = (error: unknown) => { if (!this.controller?.signal.aborted) failure(error instanceof Error ? error.message : 'Courtyard connection interrupted.') }
    this.queue = this.request({ kind: 'joinWorld' }).catch(onError)
    let lastRead = 0
    this.refresh = () => {
      const now = Date.now()
      if (this.reading || this.moving || now - lastRead < 180) return
      this.reading = true; lastRead = now
      const read = this.recheckAt && now > this.recheckAt ? this.request({ kind: 'joinWorld' }) : this.request()
      void read.catch(onError).finally(() => { this.reading = false })
    }
    const timer = window.setInterval(this.refresh, 950)
    return () => { window.clearInterval(timer); this.controller?.abort(); this.emit = this.locked = this.refresh = null; void this.realtime?.removeAllChannels(); this.realtime = null }
  }

  move(player: Player) {
    const message: Action = { kind: 'move', position: [...player.position], rotationY: player.rotationY, animState: player.animState }
    const previous = this.lastMove
    const same = previous?.kind === 'move' && previous.animState === message.animState && distance(previous.position, message.position) < .05 && Math.abs(previous.rotationY - message.rotationY) < .06
    const now = Date.now()
    if (this.moving || (same && now - this.lastSent < 6000)) return
    this.lastMove = message; this.lastSent = now; this.moving = true
    void this.action(message).catch(() => {}).finally(() => { this.moving = false })
  }

  action(action: Action) {
    const pending = this.queue.then(() => this.request(action))
    this.queue = pending.catch(() => {})
    return pending
  }
}

const sample: Profile[] = [
  { userId: 'maya', displayName: 'Maya Sen', gender: 'female', level: 8, petId: 'owl' },
  { userId: 'aarav', displayName: 'Aarav Shah', gender: 'male', level: 6, petId: 'dog' },
  { userId: 'zoya', displayName: 'Zoya Roy', gender: 'female', level: 9, petId: 'parrot' },
  { userId: 'dev', displayName: 'Dev Patel', gender: 'neutral', level: 5, petId: 'fox' },
]
const centers = [[-2.6, 11.5], [3.05, 11.3], [10, 4.8], [-10, 8.7]]
export const demoProfile: Profile = { userId: 'demo', displayName: 'Demo Student', gender: 'neutral', level: 4, petId: 'fox' }

export class LocalDemoPlaygroundProvider implements PlaygroundRealtimeProvider {
  private world = newWorld()
  private emit: ((value: Snapshot) => void) | null = null
  private started = Date.now()
  private notifications = new Set<number>()
  private roster: Profile[]
  constructor(private profile: Profile) {
    this.roster = [profile, ...sample]
    this.world.players = this.roster.map(playerFromProfile)
    this.world.friends.push({ from: profile.userId, to: 'maya' })
    this.world.requests.push({ from: 'zoya', to: profile.userId })
    this.world.groups.push({ id: 'demo-table', name: 'The Study Nook', topic: 'Science revision', adminId: 'dev', seats: 4, slot: 0, members: [{ id: 'dev', name: 'Dev Patel', seat: null }], requests: [], requested: false })
    this.tick()
  }
  private publish() { this.emit?.(snapshot(this.world, this.roster, this.profile.userId, Date.now())) }
  private tick() {
    const now = Date.now(), elapsed = (now - this.started) / 1000
    this.world.players.forEach((player, i) => {
      player.updatedAt = now
      if (i === 0 || player.seatedGroupId) return
      const center = centers[i - 1], angle = elapsed * (.29 + i * .035) + i
      player.position = [center[0] + Math.cos(angle) * 1.12, 0, center[1] + Math.sin(angle) * 1.12]
      player.rotationY = -angle; player.animState = 'walk'
    })
    maintain(this.world, now)
    this.publish()
  }
  private shortly(fn: () => void, ms = 750) {
    const timer = window.setTimeout(() => { this.notifications.delete(timer); try { fn(); this.publish() } catch { /* A simulated classmate can move out of range. */ } }, ms)
    this.notifications.add(timer)
  }
  connect(emit: (value: Snapshot) => void) {
    this.emit = emit; this.tick()
    const timer = window.setInterval(() => this.tick(), 180)
    return () => { window.clearInterval(timer); this.notifications.forEach(id => window.clearTimeout(id)); this.notifications.clear(); this.emit = null }
  }
  move(player: Player) {
    const local = this.world.players[0]
    if (local && !local.seatedGroupId) Object.assign(local, { position: [...player.position], rotationY: player.rotationY, animState: player.animState })
  }
  async action(action: Action) {
    const now = Date.now(), uid = () => crypto.randomUUID()
    mutate(this.world, this.profile, this.roster, action, now, uid, true)
    if (action.kind === 'friendRequest') {
      const peer = sample.find(person => person.userId === action.target)
      if (peer) this.shortly(() => mutate(this.world, peer, this.roster, { kind: 'friendAccept', target: this.profile.userId }, Date.now(), uid, true))
    } else if (action.kind === 'requestGroup' && action.groupId === 'demo-table') {
      this.shortly(() => mutate(this.world, sample[3], this.roster, { kind: 'approveGroup', groupId: action.groupId, target: this.profile.userId }, Date.now(), uid, true))
    } else if (action.kind === 'createGroup') {
      const group = this.world.groups.find(item => item.adminId === this.profile.userId)
      if (group) this.shortly(() => { const maya = this.world.players.find(person => person.userId === 'maya'); if (!maya) return; const at = slots[group.slot]; maya.position = [at[0] + 2, 0, at[2]]; mutate(this.world, sample[0], this.roster, { kind: 'requestGroup', groupId: group.id }, Date.now(), uid, true) }, 1100)
    } else if (action.kind === 'chat') {
      const message = this.world.messages[0], peer = sample.find(person => message?.recipients.includes(person.userId))
      if (peer) this.shortly(() => mutate(this.world, peer, this.roster, { kind: 'chat', text: action.groupId ? 'Glad to have you at the table!' : 'Hey! Want to explore the courtyard?', groupId: action.groupId }, Date.now(), uid, true), 1000)
    } else if (action.kind === 'createMatch' && action.target) {
      const peer = sample.find(person => person.userId === action.target), match = this.world.matches.at(-1)
      if (peer && match) this.shortly(() => mutate(this.world, peer, this.roster, { kind: 'joinMatch', code: match.code }, Date.now(), uid, true))
    } else if (action.kind === 'playMatch' || action.kind === 'rematch') {
      this.shortly(() => {
        const index = this.world.matches.findIndex(match => match.id === action.matchId && match.guest && sample.some(person => person.userId === match.guest))
        const match = this.world.matches[index]
        if (!match?.guest) return
        const value = match.kind === 'arena' ? botMove(match.board) : [1, 2, 0, 3, 0][match.progress[1]]
        this.world.matches[index] = playMatch(match, match.guest, value, Date.now())
      })
    }
    this.publish()
  }
}
