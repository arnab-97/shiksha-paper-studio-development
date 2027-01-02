import { botMove, playMatch } from './games'
import { angleDelta } from './motion'
import { debugPlayground, PlaygroundChannel, retryDelay, type RoomTicket } from './realtime-client'
import { distance, playerFromProfile, type Action, type Gate, type Player, type Profile, type Snapshot } from './types'
import { maintain, mutate, newWorld, snapshot } from './world'
import { slots } from './collision'

export type PlaygroundConnection = { state: 'connecting'; reconnecting?: boolean } | { state: 'connected'; transport: 'realtime' | 'heartbeat'; reconnecting?: boolean } | { state: 'error'; message: string }
type Join = { kind: 'joinWorld' }
type Move = Extract<Action, { kind: 'move' }>
type WorldResponse = { error?: string; gate?: Gate; snapshot?: Snapshot; revision?: number; channel?: RoomTicket | null }

class WorldRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

function transient(error: unknown) {
  return error instanceof WorldRequestError ? [408, 429, 502, 503, 504].includes(error.status)
    : error instanceof TypeError || (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError'))
}

export interface PlaygroundRealtimeProvider {
  connect(emit: (snapshot: Snapshot) => void, locked: (gate?: Gate) => void, status: (connection: PlaygroundConnection) => void): () => void
  move(player: Player): void
  action(action: Action): Promise<void>
}

export class SupabasePlaygroundProvider implements PlaygroundRealtimeProvider {
  private controller: AbortController | null = null
  private callbacks: { emit: (value: Snapshot) => void; locked: (gate?: Gate) => void; recovered: () => void } | null = null
  private queue: Promise<unknown> = Promise.resolve()
  private writes = 0
  private lastMove: Move | null = null
  private lastSent = 0
  private moveFailures = 0
  private nextMoveAt = 0
  private revision = -1
  private inboundOrder = 0
  private outboundOrder = 0
  private ready = false
  private refresh: (() => void) | null = null
  private latest: Player | null = null

  refreshProfile() { this.refresh?.() }

  private async request(signal: AbortSignal, body?: Action | Join) {
    signal.throwIfAborted()
    const order = ++this.outboundOrder
    const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(15_000)])
    const res = await fetch('/api/playground/world', {
      ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      credentials: 'same-origin', cache: 'no-store', signal: requestSignal,
    })
    const data = await res.json().catch((error: unknown) => { requestSignal.throwIfAborted(); if (transient(error)) throw error; return null }) as WorldResponse | null
    signal.throwIfAborted()
    if (res.status === 401 || res.status === 403) {
      this.callbacks?.locked(data?.gate)
      this.controller?.abort()
    }
    if (!res.ok || !data?.snapshot || typeof data.revision !== 'number') throw new WorldRequestError(data?.error ?? 'The courtyard returned an unexpected response.', res.status)
    if (data.revision > this.revision || (data.revision === this.revision && order > this.inboundOrder)) {
      this.revision = data.revision; this.inboundOrder = order
      this.callbacks?.emit(data.snapshot)
    }
    if (body?.kind !== 'joinWorld') this.callbacks?.recovered()
    return data
  }

  private enqueue<T>(task: () => Promise<T>) {
    const controller = this.controller
    this.writes++
    const pending = this.queue.then(task).finally(() => { if (this.controller === controller) this.writes-- })
    this.queue = pending.catch(() => {})
    return pending
  }

  connect(emit: (value: Snapshot) => void, locked: (gate?: Gate) => void, status: (connection: PlaygroundConnection) => void) {
    const controller = new AbortController(), { signal } = controller
    this.controller = controller; this.ready = false; this.queue = Promise.resolve()
    this.revision = -1; this.lastMove = this.latest = null
    this.writes = this.lastSent = this.moveFailures = this.nextMoveAt = this.outboundOrder = this.inboundOrder = 0
    let socket: 'joined' | 'joining' | 'unavailable' = 'unavailable'
    let outage: number | null = null, showTimer: number | undefined, httpDown = !navigator.onLine, permanent = ''
    let reading = false, dirty = false, timer: number | undefined, scheduledFor = Infinity
    let retries = 0, retryAt = 0, lastRead = -Infinity, recheckAt = 0, profileRequested = false, profileAfter = 0

    const publish = () => {
      if (signal.aborted) return
      const down = httpDown || socket === 'joining'
      if (down && outage === null) {
        outage = performance.now()
        showTimer = window.setTimeout(publish, 3_010)
      } else if (!down) {
        outage = null
        window.clearTimeout(showTimer)
      }
      const reconnecting = outage !== null && performance.now() - outage >= 3_000
      status(permanent ? { state: 'error', message: permanent } : this.ready && !httpDown
        ? { state: 'connected', transport: socket === 'joined' ? 'realtime' : 'heartbeat', reconnecting }
        : { state: 'connecting', reconnecting })
    }

    const channel = new PlaygroundChannel(this.userId, revision => {
      if (revision !== undefined && revision <= this.revision) return
      dirty = true; schedule(0)
    }, state => { socket = state; publish() })
    this.callbacks = { emit, locked, recovered: () => { if (this.ready && (httpDown || permanent)) { httpDown = false; permanent = ''; publish() } } }

    const schedule = (delay: number) => {
      if (signal.aborted || reading || document.hidden || !navigator.onLine) return
      const now = performance.now(), at = Math.max(now + delay, retryAt, lastRead + 120)
      if (at >= scheduledFor) return
      window.clearTimeout(timer)
      scheduledFor = at
      timer = window.setTimeout(() => { scheduledFor = Infinity; void poll() }, Math.max(0, at - now))
    }

    const poll = async () => {
      if (signal.aborted || reading || document.hidden || !navigator.onLine) return
      const now = performance.now()
      const renew = now >= recheckAt || (profileRequested && now >= profileAfter)
      reading = true; dirty = false; lastRead = now
      let delay = socket === 'joined' ? 1_500 : 650
      try {
        const result = renew ? await this.enqueue(() => this.request(signal, { kind: 'joinWorld' })) : await this.request(signal)
        if (signal.aborted) return
        if (renew) {
          this.ready = true; profileRequested = false; profileAfter = performance.now() + 5_000
          recheckAt = performance.now() + (result.channel ? 450_000 : 60_000)
          channel.update(result.channel ?? null)
        }
        httpDown = false; permanent = ''; retryAt = retries = 0
        publish()
      } catch (error) {
        if (signal.aborted) return
        debugPlayground(renew ? 'ticket/profile refresh' : 'world refresh', error)
        if (retries % 2 === 1) httpDown = true
        if (!transient(error)) permanent = error instanceof Error ? error.message : 'Could not connect to the courtyard.'
        // One retry per refresh; repeated failures back off the next refresh cycle too.
        delay = retryDelay(retries++)
        retryAt = performance.now() + delay
        publish()
      } finally {
        reading = false
        schedule(dirty ? 0 : delay)
      }
    }

    this.refresh = () => { profileRequested = true; schedule(0) }
    const visible = () => {
      if (document.hidden) { window.clearTimeout(timer); scheduledFor = Infinity; return }
      this.refresh?.()
    }
    const online = () => { retryAt = 0; channel.online(); schedule(0) }
    const offline = () => { httpDown = true; publish(); window.clearTimeout(timer); scheduledFor = Infinity }
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('online', online); window.addEventListener('offline', offline)
    signal.addEventListener('abort', () => { void channel.close() }, { once: true })
    publish(); schedule(0)
    return () => {
      window.clearTimeout(timer); window.clearTimeout(showTimer); controller.abort()
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('online', online); window.removeEventListener('offline', offline)
      if (this.controller === controller) { this.controller = this.callbacks = this.refresh = null; this.latest = null }
    }
  }

  constructor(private userId: string) {}

  private checkpoint(player: Player): Move {
    return { kind: 'move', position: [...player.position], rotationY: player.rotationY, animState: player.animState }
  }

  move(player: Player) {
    this.latest = player
    const now = performance.now(), signal = this.controller?.signal
    if (!signal || signal.aborted || !this.ready || this.writes || now < this.nextMoveAt || !navigator.onLine) return
    const previous = this.lastMove
    const turn = previous ? Math.abs(angleDelta(previous.rotationY, player.rotationY)) : Infinity
    const transition = previous?.animState !== player.animState || turn > 25 * Math.PI / 180
    const stationary = previous && !transition && distance(previous.position, player.position) < .035 && turn < .06
    if (!transition && now - this.lastSent < (stationary ? 6_000 : 145)) return
    const message = this.checkpoint(player)
    this.lastSent = now; this.lastMove = message
    void this.enqueue(() => this.request(signal, message)).then(() => {
      if (!signal.aborted) this.moveFailures = this.nextMoveAt = 0
    }, error => {
      if (signal.aborted) return
      this.lastMove = null
      this.nextMoveAt = performance.now() + retryDelay(this.moveFailures++)
      debugPlayground('location checkpoint', error)
    })
  }

  action(action: Action) {
    const signal = this.controller?.signal
    if (!signal || signal.aborted || !this.ready) return Promise.reject(new Error('The courtyard is not connected.'))
    const player = this.latest
    const requiresLocation = action.kind === 'seat' || action.kind === 'createGroup' || action.kind === 'requestGroup' || (action.kind === 'chat' && !action.groupId)
    const checkpoint = requiresLocation && player && !player.seatedGroupId && (!this.lastMove || distance(this.lastMove.position, player.position) >= .09) ? this.checkpoint(player) : null
    return this.enqueue(async () => {
      try {
        if (checkpoint) {
          await this.request(signal, checkpoint)
          this.lastMove = checkpoint
        }
        await this.request(signal, action)
      } catch (error) {
        if (transient(error)) throw new Error('The courtyard did not respond. Check the result before trying again.')
        throw error
      }
    })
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
