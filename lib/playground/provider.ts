import { createClient as authClient } from '@/lib/supabase/client'
import { CampusRoom, type Ticket } from './campusRoom'
import { receiveRemote, worldFrame } from './store'
import { botMove, playMatch } from './games'
import { distance, playerFromProfile, type Action, type Gate, type Player, type Profile, type Snapshot } from './types'
import { maintain, mutate, newWorld, snapshot } from './world'
import { slots } from './collision'

export type PlaygroundConnection =
  { state: 'connecting' } | { state: 'connected'; transport: 'realtime' | 'heartbeat' } | { state: 'error'; message: string }
type Join = { kind: 'joinWorld' | 'heartbeat'; sessionId: string }
type WorldResponse = { error?: string; gate?: Gate; snapshot?: Snapshot; revision?: number; channel?: Ticket | null }

export interface PlaygroundRealtimeProvider {
  connect(
    emit: (snapshot: Snapshot) => void,
    locked: (gate?: Gate) => void,
    status: (connection: PlaygroundConnection) => void
  ): () => void
  move(player: Player): void
  action(action: Action): Promise<void>
}

export class SupabasePlaygroundProvider implements PlaygroundRealtimeProvider {
  private emit: ((snapshot: Snapshot) => void) | null = null
  private locked: ((gate?: Gate) => void) | null = null
  private status: ((connection: PlaygroundConnection) => void) | null = null
  private controller: AbortController | null = null
  private queue: Promise<unknown> = Promise.resolve()
  private proof = ''
  private failures = 0
  private stop?: () => void
  private revision = -1
  private inboundOrder = 0
  private outboundOrder = 0
  private room: CampusRoom | null = null
  private snapshot?: Snapshot
  private sessionId = ''
  private renewSessionAt = 0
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
    if (process.env.NODE_ENV === 'development') console.debug('[playground/client]', operation, error)
    if (error instanceof Error && /TimeoutError|AbortError/.test(error.name)) return
    this.ready = false
    this.status?.({ state: 'error', message: error instanceof Error ? error.message : 'Courtyard connection interrupted.' })
  }

  private connected() {
    if (this.ready) this.status?.({ state: 'connected', transport: this.subscribed ? 'realtime' : 'heartbeat' })
  }

  private publish() {
    if (this.snapshot) this.emit?.(this.room?.project(this.snapshot) ?? this.snapshot)
  }

  private async request(controller: AbortController, body?: Action | Join, retry = true): Promise<void> {
    try {
      await this.exchange(controller, body)
      this.failures = 0
    } catch (error) {
      if (controller.signal.aborted) throw error
      if (error instanceof Error && /TimeoutError|AbortError/.test(error.name)) {
        if (body && body.kind !== 'joinWorld')
          throw new Error('Could not confirm that action. Check the result before trying again.')
        if (retry) {
          await new Promise((resolve) => setTimeout(resolve, Math.min(15000, 1000 * 2 ** Math.min(4, this.failures++))))
          return this.request(controller, body, false)
        }
      }
      throw error
    }
  }
  private async exchange(controller: AbortController, body?: Action | Join) {
    const p = worldFrame.local
    const location = p
      ? { zone: p.zone ?? 'courtyard', position: [...p.position] as Player['position'], proof: this.proof }
      : undefined
    const proofs = Array.from(this.room?.proofs.values() ?? []).slice(0, 100)
    const order = ++this.outboundOrder
    controller.signal.throwIfAborted()
    const res = await fetch('/api/playground/world', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: body ?? { kind: 'check' }, location, proofs }),
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    })
    const data = (await res.json().catch((error) => {
      if (error instanceof SyntaxError) return null
      throw error
    })) as (WorldResponse & { proof?: string }) | null
    controller.signal.throwIfAborted()
    if (res.status === 401 || res.status === 403) this.locked?.(data?.gate)
    if (res.status === 409 && body?.kind === 'heartbeat') {
      this.recheckAt = 0
      return
    }
    if (!res.ok || !data?.snapshot || typeof data.revision !== 'number') {
      const error = new Error(
        `${data?.error ?? 'The courtyard endpoint returned an unexpected response.'} [HTTP ${res.status}]`
      )
      if (res.status >= 500 || res.ok) this.report(error, body?.kind ?? 'read')
      throw error
    }
    if (data.revision > this.revision || (data.revision === this.revision && order > this.inboundOrder)) {
      this.revision = data.revision
      this.inboundOrder = order
      const local = worldFrame.local
      const self = data.snapshot.players.find((p) => p.userId === local?.userId)
      if (!self && this.ready) this.recheckAt = 0
      if (
        !body &&
        local &&
        location &&
        self &&
        !self.seatId &&
        !local.seatId &&
        location.zone === (local.zone ?? 'courtyard') &&
        location.zone === (self.zone ?? 'courtyard') &&
        distance(local.position, location.position) < 0.1 &&
        distance(location.position, self.position) > 1
      )
        local.position = [...self.position]
      if (data.proof) {
        this.proof = data.proof
        this.room?.proof(data.proof)
      }
      this.snapshot = data.snapshot
      this.publish()
    }
    if (body?.kind === 'joinWorld' || body?.kind === 'heartbeat') this.renewSessionAt = Date.now() + 8000
    if (body?.kind === 'joinWorld') {
      this.ready = true
      this.recheckAt = Date.now() + (data.channel ? 450_000 : 60_000)
      if (data.channel && worldFrame.local) {
        this.room ??= new CampusRoom(
          worldFrame.local,
          this.sessionId,
          () => this.refresh?.(),
          () => this.publish(),
          receiveRemote,
          (active) => {
            if (controller.signal.aborted || this.subscribed === active) return
            if (!active) this.recheckAt = 0
            this.subscribed = active
            this.connected()
          },
          (peerId, sessionId) => {
            void this.action({ kind: 'confirmLeave', peerId, sessionId }).catch(() => this.refresh?.())
          }
        )
        this.room.project(data.snapshot)
        void this.room.connect(data.channel)
      }
    } else if (this.recheckAt) this.ready = true
    this.connected()
  }

  connect(
    emit: (value: Snapshot) => void,
    locked: (gate?: Gate) => void,
    status: (connection: PlaygroundConnection) => void
  ) {
    this.stop?.()
    const controller = new AbortController()
    this.sessionId = crypto.randomUUID()
    this.snapshot = undefined
    const join: Join = { kind: 'joinWorld', sessionId: this.sessionId }
    this.controller = controller
    this.emit = emit
    this.locked = locked
    this.status = status
    this.ready = this.subscribed = false
    this.revision = -1
    this.proof = ''
    this.recheckAt = this.outboundOrder = this.inboundOrder = 0
    status({ state: 'connecting' })
    const fail = (error: unknown, operation: string) => {
      if (!controller.signal.aborted) this.report(error, operation)
    }
    this.queue = Promise.resolve()
      .then(() => this.request(controller, join))
      .catch((error) => fail(error, 'join'))
    let lastRead = 0,
      reading = true,
      deferred: number | undefined
    void this.queue.finally(() => {
      reading = false
    })
    this.refresh = () => {
      if (document.hidden || controller.signal.aborted || reading || deferred !== undefined) return
      const run = () => {
        deferred = undefined
        if (document.hidden || controller.signal.aborted) return
        reading = true
        lastRead = Date.now()
        const renew = lastRead >= this.recheckAt
        // The room expires sessions after 20s. Read-only proximity checks do not renew that lease.
        const renewal: Join | undefined = renew
          ? join
          : lastRead >= this.renewSessionAt ? { kind: 'heartbeat', sessionId: this.sessionId } : undefined
        const read = renewal ? this.queue.then(() => this.request(controller, renewal)) : this.request(controller)
        if (renewal) this.queue = read.catch(() => {})
        void read
          .catch((error) => fail(error, renew ? 'join' : 'heartbeat'))
          .finally(() => {
            reading = false
          })
      }
      const delay = 100 - (Date.now() - lastRead)
      if (delay > 0) deferred = window.setTimeout(run, delay)
      else run()
    }
    // Signed location receipts serve chat and membership checks, never animation.
    const timer = window.setInterval(this.refresh, 1500)
    const heartbeat = window.setInterval(() => this.room?.tick(), 500)
    const auth = authClient().auth.onAuthStateChange((event) => {
      if (event === 'TOKEN_REFRESHED' && !controller.signal.aborted) this.refreshProfile()
    })
    const recover = (event: Event) => {
      if (document.hidden) {
        this.room?.pause()
        return
      }
      if (event.type !== 'focus') this.room?.recover()
      if (event.type === 'pageshow' || event.type === 'online') this.refreshProfile()
      else this.refresh?.()
    }
    const leave = () => {
      if (!this.ready) return
      void fetch('/api/playground/world', {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'leaveWorld', sessionId: this.sessionId }),
      }).catch(() => {})
    }
    window.addEventListener('online', recover)
    window.addEventListener('pageshow', recover)
    window.addEventListener('focus', recover)
    window.addEventListener('pagehide', leave)
    document.addEventListener('visibilitychange', recover)
    return (this.stop = () => {
      if (controller.signal.aborted) return
      auth.data.subscription.unsubscribe()
      leave()
      window.removeEventListener('online', recover)
      window.removeEventListener('pageshow', recover)
      window.removeEventListener('focus', recover)
      window.removeEventListener('pagehide', leave)
      document.removeEventListener('visibilitychange', recover)
      this.stop = undefined
      window.clearInterval(heartbeat)
      window.clearInterval(timer)
      window.clearTimeout(deferred)
      controller.abort()
      this.emit = this.locked = this.status = this.refresh = null
      this.room?.dispose()
      this.room = null
    })
  }

  move(player: Player) {
    if (!document.hidden) this.room?.update(player)
  }

  action(action: Action) {
    const controller = this.controller
    if (!controller || !this.ready) return Promise.reject(new Error('The courtyard is not connected.'))
    const pending = this.queue.then(async () => {
      controller.signal.throwIfAborted()
      return this.request(controller, action)
    })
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
const centers = [
  [-2.6, 11.5],
  [3.05, 11.3],
  [7.8, 6.8],
  [-8.8, 8.7],
]
export const demoProfile: Profile = {
  userId: 'demo',
  displayName: 'Demo Student',
  gender: 'neutral',
  level: 4,
  petType: 'fox',
  petNickname: 'Foxy',
}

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
    this.world.groups.push({
      id: 'demo-table',
      name: 'The Study Nook',
      topic: 'Science revision',
      adminId: 'dev',
      seats: 4,
      slot: 0,
      members: [{ id: 'dev', name: 'Dev Patel', seat: null }],
      requests: [],
      requested: false,
    })
    this.tick()
  }
  private publish() {
    this.emit?.(snapshot(this.world, this.roster, this.profile.userId, Date.now()))
  }
  private tick() {
    const now = Date.now(),
      elapsed = (now - this.started) / 1000
    this.world.players.forEach((player, i) => {
      player.updatedAt = now
      if (i === 0 || player.seatId) return
      const center = centers[i - 1],
        angle = elapsed * (0.29 + i * 0.035) + i
      player.position = [center[0] + Math.cos(angle) * 1.12, 0, center[1] + Math.sin(angle) * 1.12]
      player.rotationY = -angle
      player.animState = 'walk'
    })
    maintain(this.world, now)
    this.publish()
  }
  private shortly(fn: () => void, ms = 750) {
    const timer = window.setTimeout(() => {
      this.notifications.delete(timer)
      try {
        fn()
        this.publish()
      } catch {
        /* A simulated classmate can move out of range. */
      }
    }, ms)
    this.notifications.add(timer)
  }
  connect(emit: (value: Snapshot) => void) {
    this.emit = emit
    this.tick()
    const timer = window.setInterval(() => this.tick(), 180)
    return () => {
      window.clearInterval(timer)
      this.notifications.forEach((id) => window.clearTimeout(id))
      this.notifications.clear()
      this.emit = null
    }
  }
  move(player: Player) {
    const local = this.world.players[0]
    if (local && !local.seatId)
      Object.assign(local, {
        zone: player.zone,
        position: [...player.position],
        rotationY: player.rotationY,
        animState: player.animState,
        stylePrefs: player.stylePrefs,
        emote: player.emote,
        emoteAt: player.emoteAt,
      })
  }
  async action(action: Action) {
    const now = Date.now(),
      uid = () => crypto.randomUUID()
    mutate(this.world, this.profile, this.roster, action, now, uid, true)
    if (action.kind === 'friendRequest') {
      const peer = sample.find((person) => person.userId === action.target)
      if (peer)
        this.shortly(() =>
          mutate(this.world, peer, this.roster, { kind: 'friendAccept', target: this.profile.userId }, Date.now(), uid, true)
        )
    } else if (action.kind === 'requestGroup' && action.groupId === 'demo-table') {
      this.shortly(() =>
        mutate(
          this.world,
          sample[3],
          this.roster,
          { kind: 'approveGroup', groupId: action.groupId, target: this.profile.userId },
          Date.now(),
          uid,
          true
        )
      )
    } else if (action.kind === 'createGroup') {
      const group = this.world.groups.find((item) => item.adminId === this.profile.userId)
      if (group)
        this.shortly(() => {
          const maya = this.world.players.find((person) => person.userId === 'maya')
          if (!maya) return
          const at = slots[group.slot]
          maya.position = [at[0] + 2, 0, at[2]]
          mutate(this.world, sample[0], this.roster, { kind: 'requestGroup', groupId: group.id }, Date.now(), uid, true)
        }, 1100)
    } else if (action.kind === 'chat') {
      const message = this.world.messages[0],
        peer = sample.find((person) => message?.recipients.includes(person.userId))
      if (peer)
        this.shortly(
          () =>
            mutate(
              this.world,
              peer,
              this.roster,
              {
                kind: 'chat',
                text: action.groupId ? 'Glad to have you at the table!' : 'Hey! Want to explore the courtyard?',
                groupId: action.groupId,
              },
              Date.now(),
              uid,
              true
            ),
          1000
        )
    } else if ((action.kind === 'createMatch' || action.kind === 'inviteMatch') && action.target) {
      const peer = sample.find((person) => person.userId === action.target)
      const match =
        action.kind === 'inviteMatch'
          ? this.world.matches.find((item) => item.id === action.matchId)
          : this.world.matches.at(-1)
      if (peer && match)
        this.shortly(() =>
          mutate(this.world, peer, this.roster, { kind: 'joinMatch', code: match.code }, Date.now(), uid, true)
        )
    } else if (action.kind === 'playMatch' || action.kind === 'rematch') {
      this.shortly(() => {
        const index = this.world.matches.findIndex(
          (match) => match.id === action.matchId && match.guest && sample.some((person) => person.userId === match.guest)
        )
        const match = this.world.matches[index]
        if (!match?.guest) return
        const value = match.kind === 'arena' ? botMove(match.board) : [1, 2, 0, 3, 0][match.progress[1]]
        this.world.matches[index] = playMatch(match, match.guest, value, Date.now())
      })
    }
    this.publish()
  }
}
