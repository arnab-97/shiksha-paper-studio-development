import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js'
import { bounds } from './collision.ts'
import { emotes, styleFor } from './style.ts'
import { normalizeGender, savedCompanion, type Player, type Snapshot } from './types.ts'

export const arcadeBus = {
  send: null as null | ((data: object) => void),
  receive: null as null | ((id: string, data: unknown) => void),
}
let removal = Promise.resolve()
export type Ticket = { topic: string; token: string }
type Packet = Player & { seq: number; session: string }
const motions = ['idle', 'walk', 'run', 'jump', 'sit', 'wave']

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
  private lastYaw = 0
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
    this.send('player_move', {
      id: p.userId,
      zN: p.zone,
      x: round(x),
      y: round(y),
      z: round(z),
      vx: velocity(0),
      vz: velocity(2),
      r: round(p.rotationY),
      a: motions.indexOf(p.animState),
      s: p.seq,
      e: p.emote ? emotes.indexOf(p.emote) + 1 : 0,
    })
    this.lastFrame = now
    this.previous = p
    this.lastYaw = p.rotationY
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
      if (this.names.has(id)) {
        players.push(this.visual(peer))
      }
    return { ...world, players, contacts: world.contacts.map((c) => ({ ...c, online: this.peers.has(c.id) })) }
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
    const { position, rotationY, animState, emote, emoteAt, updatedAt, ...metadata } = state
    void ch
      .track(metadata)
      .then((status) => {
        if (status !== 'ok') this.failed(ch)
        else if (
          this.channel === ch &&
          this.joined &&
          state.zone === this.self.zone &&
          !['walk', 'run', 'jump'].includes(this.self.animState)
        )
          this.snapshot(false)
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
    this.broadcast(state)
    if (request) {
      this.send('request_snapshot', { userId: this.self.userId })
    }
  }
  private appearance(p: Player) {
    return [
      p.zone ?? 'courtyard',
      p.gender,
      p.petType,
      p.petNickname,
      p.level,
      JSON.stringify(p.stylePrefs),
      p.seatVersion,
    ].join('|')
  }
  update(player: Player) {
    this.self = player
    if (!this.live) return
    const now = performance.now()
    const appearance = this.appearance(player)
    const seat = player.seatId ?? null
    const state = [player.animState, player.emote, player.emoteAt, seat, player.claimedAt].join('|')
    const moving = ['walk', 'run', 'jump'].includes(player.animState)
    if (
      appearance === this.lastAppearance &&
      state === this.lastState &&
      (moving
        ? now < this.nextMove && Math.cos(player.rotationY - this.lastYaw) >= Math.cos((25 * Math.PI) / 180)
        : now - this.lastSent < 3000)
    )
      return
    const p = this.current()
    if (this.lastSeat !== seat) {
      if (this.lastSeat) this.send('seat_release', { ...p, releasedSeatId: this.lastSeat })
      if (seat) this.send('seat_claim', p)
    }
    if (this.lastSeat !== seat || appearance !== this.lastAppearance) this.track(p)
    this.broadcast({ ...p, seq: ++this.seq })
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
      const p = packet(
        {
          position: base?.position ?? [0, 0, 10],
          rotationY: base?.rotationY ?? 0,
          animState: latest?.seatId ? 'sit' : 'idle',
          ...latest,
        },
        id,
        name
      )
      if (!p) continue
      next.set(id, prev && prev.session === p.session && prev.seq >= p.seq ? prev : p)
    }
    const first = !this.active
    const gained = [...next.keys()].some((id) => !this.peers.has(id))
    // Only one remaining client asks the server to verify an abrupt exit.
    // The server checks Presence independently before releasing persistent locks.
    if ([this.self.userId, ...next.keys()].sort()[0] === this.self.userId) {
      if (first) for (const id of this.initialSeats) if (!next.has(id)) this.departure?.(id)
      for (const [id, p] of this.peers) if (!next.has(id)) this.departure?.(id, p.session)
    }
    this.peers = next
    this.active = true
    this.attempt = 0
    this.transport(true)
    this.changed()
    if (gained && !first) this.snapshot(false)
    for (const id of this.proofs.keys()) if (!next.has(id)) this.proofs.delete(id)
  }
  private receive(raw: unknown, motionOnly = false) {
    if (motionOnly && raw && typeof raw === 'object' && 'id' in raw) {
      const m = raw as {
          id: string
          zN: string
          x: number
          y: number
          z: number
          vx: number
          vz: number
          r: number
          a: number
          s: number
          e: number
        },
        prev = this.peers.get(m.id)
      if (
        !prev ||
        ![m.x, m.y, m.z, m.vx, m.vz, m.r, m.a, m.s, m.e].every(Number.isFinite) ||
        m.zN !== prev.zone ||
        (m.a === 4) !== !!prev.seatId
      )
        return
      const emote = emotes[m.e - 1] ?? null
      raw = {
        ...prev,
        position: [m.x, m.y, m.z],
        rotationY: m.r,
        vx: m.vx,
        vz: m.vz,
        animState: motions[m.a],
        seq: m.s,
        emote,
        emoteAt: emote === prev.emote ? prev.emoteAt : Date.now(),
      }
    }
    const id = (raw as Partial<Packet> | null)?.userId
    if (!id) return
    const prev = this.peers.get(id)
    if (!prev) return // only Presence may add a student
    const p = packet(raw, id, prev.displayName)
    if (!p || prev.session !== p.session || p.seq <= prev.seq) return
    this.peers.set(id, p)
    this.motion(this.visual(p))
    if (motionOnly) return
    if (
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
  recover() {
    if (this.disposed) return
    if (!this.joined && this.ticket && !this.opening) this.failed(this.channel)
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
      if (!force && previous?.topic === ticket.topic && (this.channel || this.retry)) {
        await this.client?.realtime.setAuth(ticket.token)
        return
      }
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
        accessToken: async () => this.ticket?.token ?? null,
      }))
      await client.realtime.setAuth(ticket.token)
      if (this.disposed || generation !== this.generation) return
      this.attach(
        client.channel(ticket.topic, {
          config: { private: true, presence: { key: this.self.userId }, broadcast: { self: false, ack: false } },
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
        if (
          ch === this.channel &&
          this.peers.has(payload?.id) &&
          typeof payload.value === 'string' &&
          payload.value.length < 384
        )
          this.proofs.set(payload.id, payload.value)
      })
      .on('broadcast', { event: 'changed' }, () => this.refresh())
      .on('broadcast', { event: 'request_snapshot' }, () => {
        if (this.channel === ch) this.snapshot(false)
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
    removal = removal
      .then(async () => {
        if (ch) await this.client?.removeChannel(ch)
        this.client?.realtime.disconnect()
      })
      .catch(() => {})
    return removal
  }
}
