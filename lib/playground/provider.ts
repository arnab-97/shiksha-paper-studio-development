import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { botMove, playMatch } from './games'
import { distance, playerFromProfile, type Action, type Gate, type Player, type Profile, type Snapshot } from './types'
import { maintain, mutate, newWorld, snapshot } from './world'
import { slots } from './collision'

export type PlaygroundConnection = { state: 'connecting' } | { state: 'connected'; transport: 'realtime' | 'heartbeat' } | { state: 'error'; message: string }
type Ticket = { topic: string; token: string }
type Join = { kind: 'joinWorld' }
type WorldResponse = { error?: string; gate?: Gate; snapshot?: Snapshot; revision?: number; channel?: Ticket | null }

export interface PlaygroundRealtimeProvider {
  connect(emit: (snapshot: Snapshot) => void, locked: (gate?: Gate) => void, status: (connection: PlaygroundConnection) => void): () => void
  move(player: Player): void
  action(action: Action): Promise<void>
}

export class SupabasePlaygroundProvider implements PlaygroundRealtimeProvider {
  private emit: ((snapshot: Snapshot) => void) | null = null
  private locked: ((gate?: Gate) => void) | null = null
  private status: ((connection: PlaygroundConnection) => void) | null = null
  private controller: AbortController | null = null
  private queue: Promise<unknown> = Promise.resolve()
  private moving = false
  private lastMove: Extract<Action, { kind: 'move' }> | null = null
  private lastSent = 0
  private revision = -1
  private inboundOrder = 0
  private outboundOrder = 0
  private realtime: SupabaseClient | null = null
  private ticket: Ticket | null = null
  private recheckAt = 0
  private ready = false
  private subscribed = false
  private refresh: (() => void) | null = null

  refreshProfile() {
    this.recheckAt = 0
    this.refresh?.()
  }

  private report(error: unknown, operation: string) {
    if (!this.controller || this.controller.signal.aborted) return
    console.error('[playground/client]', operation, error)
    this.ready = false
    this.status?.({ state: 'error', message: error instanceof Error ? error.message : 'Courtyard connection interrupted.' })
  }

  private connected() {
    if (this.ready) this.status?.({ state: 'connected', transport: this.subscribed ? 'realtime' : 'heartbeat' })
  }

  private async subscribe(ticket: Ticket, signal: AbortSignal) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (!url || !key || signal.aborted) return
    const previousTopic = this.ticket?.topic
    this.ticket = ticket
    try {
      if (this.realtime && previousTopic === ticket.topic) { await this.realtime.realtime.setAuth(ticket.token); return }
      if (this.realtime) { await this.realtime.removeAllChannels(); this.subscribed = false }
      if (signal.aborted) return
      const client = createClient(url, key, { accessToken: async () => this.ticket?.token ?? null })
      this.realtime = client
      await client.realtime.setAuth(ticket.token)
      if (signal.aborted) return
      client.channel(ticket.topic, { config: { private: true, broadcast: { self: false, ack: false } } })
        .on('broadcast', { event: 'changed' }, () => this.refresh?.())
        .subscribe((state, error) => {
          if (signal.aborted || this.realtime !== client) return
          this.subscribed = state === 'SUBSCRIBED'
          if (this.subscribed) this.refresh?.()
          else if (state !== 'CLOSED') console.warn('[playground/realtime] Using signed-in heartbeat', state, error)
          this.connected()
        })
    } catch (error) {
      if (signal.aborted) return
      this.subscribed = false
      console.warn('[playground/realtime] Using signed-in heartbeat', error)
      this.connected()
    }
  }

  private async request(controller: AbortController, body?: Action | Join) {
    const order = ++this.outboundOrder
    controller.signal.throwIfAborted()
    const res = await fetch('/api/playground/world', {
      ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9000)]),
    })
    const data = await res.json().catch(() => null) as WorldResponse | null
    controller.signal.throwIfAborted()
    if (res.status === 401 || res.status === 403) this.locked?.(data?.gate)
    if (!res.ok || !data?.snapshot || typeof data.revision !== 'number') {
      const error = new Error(`${data?.error ?? 'The courtyard endpoint returned an unexpected response.'} [HTTP ${res.status}]`)
      if (res.status >= 500 || res.ok) this.report(error, body?.kind ?? 'read')
      throw error
    }
    if (data.revision > this.revision || (data.revision === this.revision && order > this.inboundOrder)) {
      this.revision = data.revision; this.inboundOrder = order
      this.emit?.(data.snapshot)
    }
    if (body?.kind === 'joinWorld') {
      this.ready = true
      this.recheckAt = Date.now() + (data.channel ? 450_000 : 60_000)
      if (data.channel) void this.subscribe(data.channel, controller.signal)
    } else if (this.recheckAt) this.ready = true
    this.connected()
  }

  connect(emit: (value: Snapshot) => void, locked: (gate?: Gate) => void, status: (connection: PlaygroundConnection) => void) {
    const controller = new AbortController()
    this.controller = controller; this.emit = emit; this.locked = locked; this.status = status
    this.ready = this.subscribed = this.moving = false
    this.revision = -1; this.lastMove = null; this.lastSent = this.recheckAt = this.outboundOrder = this.inboundOrder = 0
    status({ state: 'connecting' })
    const fail = (error: unknown, operation: string) => { if (!controller.signal.aborted) this.report(error, operation) }
    this.queue = this.request(controller, { kind: 'joinWorld' }).catch(error => fail(error, 'join'))
    let lastRead = 0, reading = true, deferred: number | undefined
    void this.queue.finally(() => { reading = false })
    this.refresh = () => {
      if (controller.signal.aborted || reading || deferred !== undefined) return
      const run = () => {
        deferred = undefined; reading = true; lastRead = Date.now()
        const renew = lastRead >= this.recheckAt
        const read = renew ? this.queue.then(() => this.request(controller, { kind: 'joinWorld' })) : this.request(controller)
        if (renew) this.queue = read.catch(() => {})
        void read.catch(error => fail(error, renew ? 'join' : 'heartbeat')).finally(() => { reading = false })
      }
      const delay = 100 - (Date.now() - lastRead)
      if (delay > 0) deferred = window.setTimeout(run, delay)
      else run()
    }
    const timer = window.setInterval(this.refresh, 950)
    return () => {
      window.clearInterval(timer); window.clearTimeout(deferred); controller.abort()
      this.emit = this.locked = this.status = this.refresh = null
      void this.realtime?.removeAllChannels(); this.realtime = null; this.ticket = null
    }
  }

  move(player: Player) {
    const message: Extract<Action, { kind: 'move' }> = { kind: 'move', position: [...player.position], rotationY: player.rotationY, animState: player.animState }
    const previous = this.lastMove
    const same = previous && previous.animState === message.animState && distance(previous.position, message.position) < .05 && Math.abs(previous.rotationY - message.rotationY) < .06
    const now = Date.now(), controller = this.controller
    if (!controller || !this.ready || this.moving || now - this.lastSent < (same ? 5000 : 95)) return
    this.lastMove = message; this.lastSent = now; this.moving = true
    void this.action(message).catch(error => {
      if (!controller.signal.aborted) console.error('[playground/client] movement', error)
      if (!controller.signal.aborted) this.lastMove = null
    }).finally(() => { if (!controller.signal.aborted) this.moving = false })
  }

  action(action: Action) {
    const controller = this.controller
    if (!controller || !this.ready) return Promise.reject(new Error('The courtyard is not connected.'))
    const pending = this.queue.then(() => this.request(controller, action))
    this.queue = pending.catch(() => {})
    return pending
  }
}

const sample: Profile[] = [
  { userId: 'maya', displayName: 'Maya Sen', gender: 'female', level: 8, petType: 'owl', petNickname: 'Olive' },
  { userId: 'aarav', displayName: 'Aarav Shah', gender: 'male', level: 6, petType: 'puppy', petNickname: 'Puppy' },
  { userId: 'zoya', displayName: 'Zoya Roy', gender: 'female', level: 9, petType: 'rabbit', petNickname: 'Clover' },
  { userId: 'dev', displayName: 'Dev Patel', gender: 'neutral', level: 5, petType: 'otter', petNickname: 'Pebble' },
]
const centers = [[-2.6, 11.5], [3.05, 11.3], [7.8, 6.8], [-8.8, 8.7]]
export const demoProfile: Profile = { userId: 'demo', displayName: 'Demo Student', gender: 'neutral', level: 4, petType: 'fox', petNickname: 'Foxy' }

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
    } else if ((action.kind === 'createMatch' || action.kind === 'inviteMatch') && action.target) {
      const peer = sample.find(person => person.userId === action.target)
      const match = action.kind === 'inviteMatch' ? this.world.matches.find(item => item.id === action.matchId) : this.world.matches.at(-1)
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
