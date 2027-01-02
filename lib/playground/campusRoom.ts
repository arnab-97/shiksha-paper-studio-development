import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js'
import { bounds } from './collision.ts'
import { emotes, styleFor } from './style.ts'
import { normalizeGender, savedCompanion, type Player, type Snapshot } from './types.ts'

export const arcadeBus = {
  send: null as null | ((data: object) => void),
  receive: null as null | ((id: string, data: unknown) => void),
}
let removal = Promise.resolve()
export type Ticket = NonNullable<ReturnType<typeof import('./realtime').playgroundChannel>>
type Packet = Player & { seq: number; session: string }
const motions = ['idle', 'walk', 'run', 'jump', 'sit', 'wave', 'interact']
type Movement = {
  playerId: string
  session: string
  ts: number
  seq: number
  zone: NonNullable<Player['zone']>
  x: number
  y: number
  z: number
  rotY: number
  vx: number
  vy: number
  vz: number
  activity: Exclude<Player['animState'], 'wave'>
  emote?: Player['emote']
  emoteAt?: number
  seatId?: string
  seatedGroupId?: string
  seatVersion?: number
  claimedAt?: number
}

// Broadcast is visual only. The signed-in world remains authoritative for the
// roster, names, membership, seat assignments, proximity checks and game actions.
function packet(raw: unknown, id: string, name: string): Packet | null {
  if (!raw || typeof raw !== 'object') return null
  const p = raw as Packet
  if (
    p.userId !== id ||
    typeof p.session !== 'string' ||
    !Number.isSafeInteger(p.seq) ||
    !Array.isArray(p.position) ||
    p.position.length !== 3 ||
    !p.position.every(Number.isFinite) ||
    Math.abs(p.position[0]) > bounds ||
    Math.abs(p.position[2]) > bounds ||
    p.position[1] < 0 ||
    p.position[1] > 1.5 ||
    !Number.isFinite(p.rotationY) ||
    !motions.includes(p.animState)
  )
    return null
  const gender = normalizeGender(p.gender)
  return {
    userId: id,
    displayName: name,
    zone: p.zone === 'game_zone' ? 'game_zone' : 'courtyard',
    ts: Number.isFinite(p.ts) ? p.ts : undefined,
    vy: Number.isFinite(p.vy) ? p.vy : 0,
    vx: Number.isFinite(p.vx) ? p.vx : 0,
    vz: Number.isFinite(p.vz) ? p.vz : 0,
    session: p.session,
    seq: p.seq,
    gender,
    level: Number.isSafeInteger(p.level) ? p.level : 1,
    position: [...p.position],
    rotationY: p.rotationY,
    animState: p.animState,
    updatedAt: Date.now(),
    arrival: performance.now(),
    seatedGroupId: typeof p.seatedGroupId === 'string' ? p.seatedGroupId : null,
    seatVersion: Number.isSafeInteger(p.seatVersion) ? p.seatVersion : 0,
    seatId: typeof p.seatId === 'string' ? p.seatId : null,
    claimedAt: Number.isSafeInteger(p.claimedAt) ? p.claimedAt : undefined,
    stylePrefs: styleFor(gender, p.stylePrefs),
    ...savedCompanion(p.petType, p.petNickname),
    emote: p.emote && emotes.includes(p.emote) ? p.emote : null,
    emoteAt: Number.isFinite(p.emoteAt) ? p.emoteAt : 0,
  }
}

export class CampusRoom {
  private channel?: RealtimeChannel
  private client?: SupabaseClient
  private ticket?: Ticket
  private active = false
  private disposed = false
  private joined = false
  private attempt = 0
  private generation = 0
  private retry?: ReturnType<typeof setTimeout>
  private seq = 0
  private silent = new Set<string>()
  private paused = false
  private previous?: Packet
  private lastFrame = 0
  private opening = false
  readonly proofs = new Map<string, string>()
  proof(value: string) {
    this.send('location', { id: this.self.userId, value })
  }
  private game = (data: object) => this.send('arcade', { id: this.self.userId, data })
  private broadcast(p: Packet) {
    const now = performance.now(),
      old = this.previous,
      dt = Math.max(0.04, (now - this.lastFrame) / 1000)
    const [x, y, z] = p.position,
      moving = old && old.zone === p.zone && ['jump', 'walk', 'run'].includes(p.animState)
    const round = (n: number) => Math.round(n * 1000) / 1000
    const velocity = (i: number) =>
      moving && old ? round(Math.max(-6.7, Math.min(6.7, (p.position[i] - old.position[i]) / dt))) : 0
    const frame: Movement = {
      playerId: p.userId,
      session: p.session,
      seq: p.seq,
      ts: p.updatedAt,
      zone: p.zone ?? 'courtyard',
      x: round(x),
      y: round(y),
      z: round(z),
      rotY: round(p.rotationY),
      vx: velocity(0),
      vy: velocity(1),
      vz: velocity(2),
      activity: p.animState === 'wave' || (p.emote && p.animState === 'idle') ? 'interact' : p.animState,
      emote: p.emote ?? undefined,
      emoteAt: p.emote ? p.emoteAt : undefined,
      seatId: p.seatId ?? undefined,
      seatedGroupId: p.seatedGroupId ?? undefined,
      seatVersion: p.seatVersion,
      claimedAt: p.seatId ? p.claimedAt : undefined,
    }
    this.send('player_move', frame)
    this.lastFrame = now
    this.previous = p
  }
  private nextMove = 0
  private lastSent = 0
  private lastState = ''
  private lastAppearance = ''
  private lastSeat: string | null = null
  private peers = new Map<string, Packet>()
  private names = new Map<string, string>()
  private committed = new Map<string, Player>()
  private initialSeats: string[] = []
  private self: Player
  private readonly session: string
  private readonly refresh: () => void
  private readonly changed: () => void
  private readonly motion: (p: Player) => void
  private readonly transport: (active: boolean) => void
  private readonly departure?: (id: string, session?: string) => void

  constructor(
    player: Player,
    session: string,
    refresh: () => void,
    changed: () => void,
    motion: (p: Player) => void,
    transport: (active: boolean) => void,
    departure?: (id: string, session?: string) => void
  ) {
    this.self = player
    this.session = session
    this.refresh = refresh
    this.changed = changed
    this.motion = motion
    this.transport = transport
    this.departure = departure
  }

  get live() {
    return this.active && this.joined
  }
  private visual(peer: Packet): Player {
    const saved = this.committed.get(peer.userId)
    if (saved && (saved.seatVersion ?? 0) > (peer.seatVersion ?? 0)) return saved
    return peer
  }
  project(world: Snapshot): Snapshot {
    this.committed = new Map(world.players.map((p) => [p.userId, p]))
    this.names = new Map(world.contacts.map((c) => [c.id, c.name]))
    if (!this.active) {
      this.initialSeats = world.players.filter((p) => p.userId !== this.self.userId && p.seatId).map((p) => p.userId)
      return world
    }
    const players = world.players.filter((p) => p.userId === this.self.userId)
    for (const [id, peer] of this.peers)
      if (this.names.has(id) && !this.silent.has(id)) {
        players.push(this.visual(peer))
      }
    return {
      ...world,
      players,
      contacts: world.contacts.map((c) => ({ ...c, online: this.peers.has(c.id) && !this.silent.has(c.id) })),
    }
  }

  private current(): Packet {
    const {
      userId,
      displayName,
      level,
      gender,
      petType,
      petNickname,
      stylePrefs,
      position,
      rotationY,
      animState,
      seatedGroupId,
      seatId,
      seatVersion,
      claimedAt,
      emote,
      emoteAt,
    } = this.self
    return {
      userId,
      displayName,
      level,
      gender,
      petType,
      petNickname,
      stylePrefs,
      zone: this.self.zone ?? 'courtyard',
      position: [...position],
      rotationY,
      animState,
      seatedGroupId,
      seatId: seatId ?? null,
      seatVersion,
      claimedAt,
      emote,
      emoteAt,
      seq: ++this.seq,
      session: this.session,
      updatedAt: Date.now(),
    }
  }
  private send(event: string, payload: object) {
    const ch = this.channel
    if (!ch || !this.joined) return
    void ch
      .send({ type: 'broadcast', event, payload })
      .then((status) => {
        if (status !== 'ok') this.failed(ch)
      })
      .catch(() => this.failed(ch))
  }
  private track(state: Packet) {
    const ch = this.channel
    if (!ch || !this.joined) return
    // Keep live transforms off Presence. The joining client requests a fresh frame after sync.
    const {
      userId,
      session,
      seq,
      zone,
      gender,
      stylePrefs,
      level,
      petType,
      petNickname,
      seatId,
      seatVersion,
      claimedAt,
      seatedGroupId,
    } = state
    void ch
      .track({
        userId,
        session,
        seq,
        zone,
        gender,
        stylePrefs,
        level,
        petType,
        petNickname,
        seatId,
        seatVersion,
        claimedAt,
        seatedGroupId,
      })
      .then((status) => {
        if (status !== 'ok') this.failed(ch)
      })
      .catch(() => this.failed(ch))
  }
  private snapshot(request: boolean) {
    const state = this.current()
    if (request) {
      this.track(state)
      this.lastSeat = state.seatId ?? null
      this.lastAppearance = this.appearance(state)
    }
    this.broadcast(request ? { ...state, seq: ++this.seq } : state)
    if (request) {
      this.send('request_snapshot', { userId: this.self.userId })
    }
  }
  private appearance(p: Player) {
    return [p.zone ?? 'courtyard', p.gender, p.petType, p.petNickname, p.level, JSON.stringify(p.stylePrefs), p.seatVersion].join(
      '|'
    )
  }
  update(player: Player) {
    this.self = player
    if (!this.live || this.paused) return
    const now = performance.now()
    const appearance = this.appearance(player)
    const seat = player.seatId ?? null
    const state = [player.animState, player.emote, player.emoteAt, seat, player.claimedAt].join('|')
    const prev = this.previous
    const moving =
      ['walk', 'run', 'jump'].includes(player.animState) ||
      !prev ||
      player.position.some((n, i) => Math.abs(n - prev.position[i]) > 0.001) ||
      Math.abs(player.rotationY - prev.rotationY) > 0.001
    if (
      appearance === this.lastAppearance &&
      state === this.lastState &&
      (moving ? now < this.nextMove : now - this.lastSent < 2500)
    )
      return
    const p = this.current()
    if (this.lastSeat !== seat) {
      if (this.lastSeat) this.send('seat_release', { ...p, releasedSeatId: this.lastSeat })
      if (seat) this.send('seat_claim', p)
    }
    const tracking = this.lastSeat !== seat || appearance !== this.lastAppearance
    if (tracking) this.track(p)
    this.broadcast(tracking ? { ...p, seq: ++this.seq } : p)
    const interval = 1000 / 14
    this.nextMove =
      (moving && state === this.lastState && now >= this.nextMove && now - this.nextMove < interval ? this.nextMove : now) +
      interval
    this.lastSeat = seat
    this.lastState = state
    this.lastAppearance = appearance
    this.lastSent = now
  }
  // Consume presenceState after the whole Phoenix diff, including multi-tab leaves.
  private sync(ch: RealtimeChannel) {
    if (this.channel !== ch || !this.joined) return
    const all = ch.presenceState<Packet>()
    if (!all[this.self.userId]?.some((p) => p.session === this.session)) return
    const next = new Map<string, Packet>()
    for (const [id, entries] of Object.entries(all)) {
      const name = this.names.get(id)
      if (!name || id === this.self.userId) continue
      const latest = entries.at(-1)
      const prev = this.peers.get(id)
      const base = prev?.session === latest?.session ? prev : this.committed.get(id)
      if (prev && latest && prev.session === latest.session && prev.seq >= latest.seq) {
        // A style update can arrive after a newer motion frame. Preserve the latest pose.
        const gender = normalizeGender(latest.gender)
        next.set(id, {
          ...prev,
          gender,
          stylePrefs: styleFor(gender, latest.stylePrefs),
          level: Number.isSafeInteger(latest.level) ? latest.level : prev.level,
          ...savedCompanion(latest.petType, latest.petNickname),
        })
        continue
      }
      const p = packet(
        {
          position: base?.position ?? [0, 0, 10],
          rotationY: base?.rotationY ?? 0,
          animState: latest?.seatId ? 'sit' : base?.animState === 'sit' ? 'idle' : (base?.animState ?? 'idle'),
          ...latest,
        },
        id,
        name
      )
      if (!p) continue
      next.set(id, p)
    }
    const first = !this.active
    const gained = [...next.keys()].some((id) => !this.peers.has(id))
    // Only one remaining client asks the server to verify an abrupt exit.
    // The server checks Presence independently before releasing persistent locks.
    if ([this.self.userId, ...next.keys()].sort()[0] === this.self.userId) {
      if (first) for (const id of this.initialSeats) if (!next.has(id)) this.departure?.(id)
      for (const [id, p] of this.peers) if (!next.has(id)) this.departure?.(id, p.session)
    }
    for (const id of this.silent) if (next.get(id)?.arrival !== this.peers.get(id)?.arrival) this.silent.delete(id)
    this.peers = next
    this.active = true
    this.attempt = 0
    this.transport(true)
    this.changed()
    if (first) this.send('request_snapshot', { userId: this.self.userId })
    else if (gained && !this.paused) this.snapshot(false)
    for (const id of this.proofs.keys()) if (!next.has(id)) this.proofs.delete(id)
  }
  private receive(raw: unknown, motionOnly = false) {
    if (this.paused) return
    if (motionOnly && raw && typeof raw === 'object' && 'playerId' in raw) {
      const m = raw as Movement
      const prev = this.peers.get(m.playerId)
      if (
        !prev ||
        m.playerId === this.self.userId ||
        prev.session !== m.session ||
        ![m.ts, m.vx, m.vy, m.vz, m.rotY].every(Number.isFinite) ||
        (m.zone !== 'courtyard' && m.zone !== 'game_zone') ||
        (m.activity === 'sit') !== !!m.seatId ||
        (m.seatVersion ?? 0) < (prev.seatVersion ?? 0)
      )
        return
      raw = {
        ...prev,
        ts: m.ts,
        seq: m.seq,
        position: [m.x, m.y, m.z],
        rotationY: m.rotY,
        zone: m.zone,
        animState: m.activity,
        vx: m.vx,
        vy: m.vy,
        vz: m.vz,
        seatId: m.seatId ?? null,
        claimedAt: m.claimedAt,
        seatVersion: m.seatVersion,
        seatedGroupId: m.seatedGroupId ?? null,
        emote: m.emote ?? null,
        emoteAt: m.emote === prev.emote && m.emoteAt === prev.emoteAt ? prev.emoteAt : (m.emoteAt ?? Date.now()),
      }
    }
    const id = (raw as Partial<Packet> | null)?.userId
    if (!id || id === this.self.userId) return
    const prev = this.peers.get(id)
    if (!prev) return // only Presence may add a student
    const p = packet(raw, id, prev.displayName)
    if (!p || prev.session !== p.session || p.seq <= prev.seq) return
    this.peers.set(id, p)
    this.motion(this.visual(p))
    if (
      this.silent.delete(id) ||
      p.zone !== prev.zone ||
      p.seatId !== prev.seatId ||
      p.seatVersion !== prev.seatVersion ||
      p.gender !== prev.gender ||
      p.petType !== prev.petType ||
      p.petNickname !== prev.petNickname ||
      JSON.stringify(p.stylePrefs) !== JSON.stringify(prev.stylePrefs)
    )
      this.changed()
  }
  private failed(ch?: RealtimeChannel) {
    if (this.disposed || ch !== this.channel || this.retry) return
    this.joined = false
    if (arcadeBus.send === this.game) arcadeBus.send = null
    this.transport(false)
    this.retry = setTimeout(
      () => {
        this.retry = undefined
        if (this.ticket) void this.connect(this.ticket, true)
      },
      Math.min(15000, 1000 * 2 ** Math.min(5, this.attempt++))
    )
  }
  // Timeout only the visual roster. Seat release still requires a verified Presence leave.
  tick(now = performance.now()) {
    if (this.paused || this.disposed) return
    let changed = false
    for (const [id, p] of this.peers) {
      if (!this.silent.has(id) && now - (p.arrival ?? now) >= 12000) {
        this.silent.add(id)
        changed = true
      }
    }
    if (changed) this.changed()
    if (now - this.lastSent >= 2500) this.update(this.self)
  }
  pause() {
    if (this.paused) return
    this.paused = true
    if (this.joined && !this.self.seatId) {
      const stopped = this.current()
      stopped.animState = 'idle'
      stopped.position[1] = 0
      this.broadcast(stopped)
    }
  }
  recover() {
    if (this.disposed) return
    this.paused = false
    this.previous = undefined
    this.nextMove = 0
    if (this.joined) this.snapshot(true)
    else if (this.ticket && !this.opening) void this.connect(this.ticket, true)
  }
  async connect(ticket: Ticket, force = false) {
    if (this.disposed) return
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (!url || !key) return
    const previous = this.ticket
    this.ticket = ticket
    if (this.opening) return
    this.opening = true
    try {
      await removal
      if (this.disposed) return
      if (!force && previous?.topic === ticket.topic && (this.channel || this.retry)) return
      const generation = ++this.generation
      clearTimeout(this.retry)
      this.retry = undefined
      const old = this.channel
      this.channel = undefined
      this.joined = false
      if (old) await this.client?.removeChannel(old)
      if (this.disposed || generation !== this.generation) return
      const client = (this.client ??= createClient(url, key, {
        realtime: { heartbeatIntervalMs: 15000, timeout: 20000 },
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      }))
      if (this.disposed || generation !== this.generation) return
      this.attach(
        client.channel(ticket.topic, {
          config: { private: false, presence: { key: this.self.userId }, broadcast: { self: false, ack: false } },
        })
      )
    } catch {
      this.failed(this.channel)
    } finally {
      this.opening = false
    }
  }
  attach(ch: RealtimeChannel) {
    this.channel = ch
    let pending = false
    const sync = () => {
      if (pending) return
      pending = true
      queueMicrotask(() => {
        pending = false
        this.sync(ch)
      })
    }
    ch.on('presence', { event: 'sync' }, sync)
      .on('presence', { event: 'join' }, sync)
      .on('presence', { event: 'leave' }, sync)
      .on('broadcast', { event: 'arcade' }, ({ payload }) => {
        if (ch === this.channel && this.peers.has(payload?.id)) arcadeBus.receive?.(payload.id, payload.data)
      })
      .on('broadcast', { event: 'location' }, ({ payload }) => {
        if (ch === this.channel && this.peers.has(payload?.id) && typeof payload.value === 'string' && payload.value.length < 384)
          this.proofs.set(payload.id, payload.value)
      })
      .on('broadcast', { event: 'changed' }, () => this.refresh())
      .on('broadcast', { event: 'request_snapshot' }, () => {
        if (!this.paused && this.channel === ch) this.snapshot(false)
      })
    for (const event of ['player_move', 'seat_claim', 'seat_release']) {
      ch.on('broadcast', { event }, ({ payload }) => {
        if (ch === this.channel) this.receive(payload, event === 'player_move')
      })
    }
    ch.subscribe((status) => {
      if (this.disposed || this.channel !== ch) return
      if (status === 'SUBSCRIBED') {
        clearTimeout(this.retry)
        this.retry = undefined
        if (this.joined) return
        this.joined = true
        arcadeBus.send = this.game
        this.snapshot(true)
        this.refresh()
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') this.failed(ch)
    })
  }
  dispose() {
    this.disposed = true
    clearTimeout(this.retry)
    const ch = this.channel
    this.channel = undefined
    if (arcadeBus.send === this.game) arcadeBus.send = null
    this.peers.clear()
    this.silent.clear()
    removal = removal
      .then(async () => {
        if (ch) await this.client?.removeChannel(ch)
        this.client?.realtime.disconnect()
      })
      .catch(() => {})
    return removal
  }
}
