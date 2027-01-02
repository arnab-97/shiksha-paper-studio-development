import assert from 'node:assert/strict'
import test from 'node:test'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { CampusRoom } from './campusRoom.ts'
import { clearAt, slots } from './collision.ts'
import { benchSeats, chairs, occupancy, seatOption, seatsFor } from './seats.ts'
import { styleFor } from './style.ts'
import { emptySnapshot, normalizeGender, playerFromProfile, type CampusGroup, type Player, type Profile } from './types.ts'
import { leaveSession, maintain, mutate, newWorld, snapshot } from './world.ts'

function student(userId: string): Player {
  return playerFromProfile({ userId, displayName: userId, level: 1, gender: 'female', petType: 'fox', petNickname: 'Luna' })
}
const now = Date.now()
const table: CampusGroup = {
  id: 'team',
  adminId: 'b',
  slot: 0,
  seats: 4,
  name: 'Reading',
  topic: '',
  members: [
    { id: 'b', name: 'B', seat: null },
    { id: 'a', name: 'A', seat: null },
  ],
  requests: [],
  requested: false,
}
function profile(p: Player): Profile {
  const { userId, displayName, gender, level, petType, petNickname } = p
  return { userId, displayName, gender, level, petType, petNickname }
}
test('profile gender aliases are normalized and style input stays cosmetic', () => {
  for (const key of ['f', 'Girl', ' woman ', 'FEMALE']) assert.equal(normalizeGender(key), 'female')
  for (const key of ['m', 'BOY', ' Man ', 'Male']) assert.equal(normalizeGender(key), 'male')
  for (const key of [null, undefined, 'unspecified', 'nonbinary', 'neutral', false]) assert.equal(normalizeGender(key), 'neutral')
  assert.deepEqual(styleFor('male', { gender: 'girl', accent: -1, haircut: 10, bow: true }), styleFor('male'))
})
test('the seat registry covers every bench and ten six-person tables without duplicate IDs or positions', () => {
  const seats = seatsFor(slots.map((_, slot) => ({ ...table, id: String(slot), slot, seats: 6 })))
  assert.equal(benchSeats.length, 36)
  assert.equal(seats.length, 101)
  assert.equal(new Set(seats.map((s) => s.seatId)).size, seats.length)
  assert.equal(new Set(seats.map((s) => s.position.map((n) => n.toFixed(2)).join(','))).size, seats.length)
})
test('races on every bench and table resolve by timestamp then ID, and standing exits solid benches', () => {
  for (const seat of [...benchSeats, ...chairs(table)]) {
    for (const earlier of [true, false]) {
      const world = newWorld(),
        a = student('a'),
        b = student('b')
      world.groups = [structuredClone(table)]
      world.players = [a, b]
      for (const p of world.players) p.position = [...seat.position]
      for (const p of [b, a])
        mutate(
          world,
          profile(p),
          world.players,
          { kind: 'takeSeat', seatId: seat.seatId, claimedAt: now + (earlier && p === b ? 1 : 0) },
          now + 2,
          () => '',
          true
        )
      assert.equal(a.seatId, seat.seatId)
      assert.notEqual(b.seatId, seat.seatId)
      assert.equal(occupancy(world.players).get(seat.seatId)?.userId, 'a')
      maintain(world, now + 300000)
      assert.equal(a.seatId, seat.seatId)
      mutate(world, profile(a), world.players, { kind: 'standUp' }, now + 300001, () => '', true)
      assert.ok(!a.seatId && clearAt(a.position[0], a.position[2], world.groups))
    }
  }
})
test('nearest seat wins, full benches block, and an explicit leave releases the claim', () => {
  const world = newWorld()
  for (let i = 0; i < 4; i++) {
    const p = student('student' + i)
    p.position = [...benchSeats[2].position]
    p.sessionId = 'session'
    world.players.push(p)
    const option = seatOption(p, [], occupancy(world.players))
    if (i === 3) {
      assert.equal(option?.label, 'All seats occupied (3/3)')
      break
    }
    assert.equal(option?.seat?.index, 2 - i)
    mutate(
      world,
      profile(p),
      world.players,
      { kind: 'takeSeat', seatId: option!.seat!.seatId, claimedAt: now + i },
      now + i,
      () => '',
      true
    )
  }
  const p = world.players[0]
  mutate(world, profile(p), world.players, { kind: 'leaveWorld', sessionId: 'session' }, now + 100, () => '', true)
  assert.equal(occupancy(world.players).size, 2)
})
test('idle classmates at opposite corners remain visible while chat is restricted to eight meters', () => {
  const world = newWorld(),
    a = student('a'),
    b = student('b')
  world.players = [a, b]
  a.position = [-50, 0, -50]
  b.position = [50, 0, 50]
  maintain(world, now + 120000)
  assert.equal(snapshot(world, world.players, 'a', now + 120000).players.length, 2)
  const chat = () =>
    mutate(world, profile(a), world.players, { kind: 'chat', groupId: null, text: 'Hi' }, now + 120000, () => '', true)
  assert.throws(chat, /8 m/)
  b.position = [-42, 0, -50]
  chat()
  assert.equal(snapshot(world, world.players, 'b', now + 120000).messages.length, 1)
})
test('approval from afar never reserves a chair, and kick and disband release seats', () => {
  const w = newWorld(),
    a = student('a'),
    b = student('b')
  w.players = [a, b]
  w.groups = [{ ...structuredClone(table), members: [{ id: 'b', name: 'b', seat: null }], requests: [{ id: 'a', name: 'a' }] }]
  mutate(w, profile(b), w.players, { kind: 'approveGroup', target: 'a', groupId: 'team' }, now, () => '', true)
  assert.equal(w.groups[0].members[1].seat, null)
  for (const p of [a, b]) {
    p.position = [...chairs(table)[3].position]
    mutate(w, profile(p), w.players, { kind: 'seat', groupId: 'team' }, now, () => '', true)
  }
  assert.equal(a.seatId, chairs(table)[3].seatId)
  assert.notEqual(a.seatId, b.seatId)
  mutate(w, profile(b), w.players, { kind: 'kick', target: 'a', groupId: 'team' }, now, () => '', true)
  assert.ok(!a.seatId)
  mutate(w, profile(b), w.players, { kind: 'disbandGroup', groupId: 'team' }, now, () => '', true)
  assert.equal(occupancy(w.players).size, 0)
})

class FakeChannel {
  handlers = new Map<string, (value: unknown) => void>()
  state: Record<string, unknown[]> = {}
  sent: { event: string; payload: unknown }[] = []
  status = (state: string) => {
    void state
  }
  on(type: string, filter: { event: string }, fn: (value: unknown) => void) {
    this.handlers.set(type + filter.event, fn)
    return this
  }
  subscribe(fn: (state: string) => void) {
    this.status = fn
    fn('SUBSCRIBED')
  }
  presenceState() {
    return this.state
  }
  async send(event: { event: string; payload: unknown }) {
    this.sent.push(event)
    return 'ok'
  }
  async track(p: Player) {
    this.state[p.userId] = [p]
    this.sync()
    return 'ok'
  }
  async untrack() {
    return 'ok'
  }
  sync() {
    this.handlers.get('presencesync')?.({})
  }
}
test('Presence retains silent peers across HTTP refresh, rejects stale packets and removes only the last tab on leave', async () => {
  const p = student('a'),
    peer = { ...student('b'), session: 'tab', seq: 1, position: [-50, 0, -50] }
  const ch = new FakeChannel()
  const motions: Player[] = []
  const left: string[] = []
  const room = new CampusRoom(
    p,
    'self',
    () => {},
    () => {},
    (m) => motions.push(m),
    () => {},
    (id, tab) => left.push(id + ':' + tab)
  )
  const world = {
    ...emptySnapshot,
    players: [p],
    contacts: [{ id: 'b', name: 'B', online: false, muted: false, relationship: 'friend' as const }],
  }
  room.project(world)
  room.attach(ch as unknown as RealtimeChannel)
  ch.state.b = [peer]
  ch.sync()
  await Promise.resolve()
  assert.equal(room.project(world).players.length, 2)
  const move = ch.handlers.get('broadcastplayer_move')!
  move({ payload: { ...peer, seq: 3, position: [50, 0, 50] } })
  move({ payload: { ...peer, seq: 2 } })
  assert.equal(motions.length, 1)
  assert.deepEqual(room.project(world).players[1].position, [50, 0, 50])
  assert.ok(motions[0].arrival)
  p.seatId = benchSeats[0].seatId
  p.claimedAt = now
  p.animState = 'sit'
  room.update(p)
  p.seatId = null
  p.animState = 'idle'
  room.update(p)
  assert.ok(ch.sent.some((e) => e.event === 'seat_claim') && ch.sent.some((e) => e.event === 'seat_release'))
  ch.status('CHANNEL_ERROR')
  assert.equal(room.project(world).players.length, 2)
  ch.status('SUBSCRIBED')
  assert.equal(ch.sent.at(-1)?.event, 'request_snapshot')
  ch.state.b = [{ ...peer, session: 'other' }]
  ch.handlers.get('presenceleave')?.({})
  await Promise.resolve()
  assert.equal(room.project(world).players.length, 2)
  delete ch.state.b
  ch.handlers.get('presenceleave')?.({})
  await Promise.resolve()
  assert.equal(room.project(world).players.length, 1)
  assert.deepEqual(left, ['b:other'])
  move({ payload: { ...peer, seq: 4 } })
  assert.equal(motions.length, 1)
  room.dispose()
})
test('a verified disconnect releases the seat and restores only the last safe position on return', () => {
  const w = newWorld(),
    a = student('a'),
    b = student('b')
  const seat = benchSeats.at(-1)!
  a.position = [...seat.position]
  b.position = [...seat.position]
  a.sessionId = 'old'
  w.players = [a, b]
  const take = { kind: 'takeSeat' as const, seatId: seat.seatId, claimedAt: now }
  mutate(w, profile(a), w.players, take, now, () => '')
  leaveSession(w, 'a', 'stale', true)
  assert.equal(occupancy(w.players).size, 1)
  leaveSession(w, 'a', 'old', true)
  assert.equal(occupancy(w.players).size, 0)
  const expected = [...a.position]
  mutate(w, profile(b), w.players, take, now + 1, () => '')
  mutate(w, profile(a), w.players, null, now + 2, () => '')
  const returned = w.players.find((p) => p.userId === 'a')!
  assert.deepEqual(returned.position, expected)
  assert.ok(!returned.seatId)
  assert.equal(occupancy(w.players).get(seat.seatId)?.userId, 'b')
})
test('motion broadcasts follow the 14 Hz clock, transitions are immediate and idle heartbeats resume', async (t) => {
  let ms = 10000
  t.mock.method(performance, 'now', () => ms)
  const p = student('a'),
    ch = new FakeChannel()
  const room = new CampusRoom(
    p,
    'tab',
    () => {},
    () => {},
    () => {},
    () => {}
  )
  room.attach(ch as unknown as RealtimeChannel)
  await Promise.resolve()
  ch.sent = []
  p.animState = 'run'
  for (let frame = 0; frame < 60; frame++) {
    ms = 10000 + (frame * 1000) / 60
    room.update(p)
  }
  const count = () => ch.sent.filter((e) => e.event === 'player_move').length
  assert.equal(count(), 14)
  p.animState = 'jump'
  room.update(p)
  p.animState = 'idle'
  room.update(p)
  p.emote = 'Wave'
  room.update(p)
  assert.equal(count(), 17)
  ms += 2499
  room.update(p)
  assert.equal(count(), 17)
  ms++
  room.update(p)
  assert.equal(count(), 18)
  for (const problem of ['CLOSED', 'TIMED_OUT', 'CHANNEL_ERROR']) {
    ch.status(problem)
    assert.equal(room.live, false)
    ch.status('SUBSCRIBED')
    assert.equal(ch.sent.at(-1)?.event, 'request_snapshot')
    await Promise.resolve()
    assert.equal(room.live, true)
  }
  room.dispose()
})

test('late motion from a paused tab cannot undo a committed seat handoff', async () => {
  const p = student('a'),
    b = student('b'),
    ch = new FakeChannel()
  const motions: Player[] = []
  const room = new CampusRoom(
    p,
    'tab',
    () => {},
    () => {},
    (peer) => motions.push(peer),
    () => {}
  )
  const peer = { ...b, session: 'previous', seq: 1, seatId: benchSeats[0].seatId, seatVersion: 10, animState: 'sit' }
  ch.state.b = [peer]
  const world = {
    ...emptySnapshot,
    players: [p, b],
    contacts: [{ id: 'b', name: 'B', online: true, muted: false, relationship: 'friend' as const }],
  }
  room.project(world)
  room.attach(ch as unknown as RealtimeChannel)
  await Promise.resolve()
  assert.equal(room.project(world).players[1].seatId, peer.seatId)
  p.seatId = peer.seatId
  p.seatVersion = b.seatVersion = 11
  assert.equal(room.project(world).players[1].seatId, null)
  ch.handlers.get('broadcastplayer_move')!({ payload: { ...peer, seq: 2 } })
  assert.equal(motions[0].seatId, null)
  room.dispose()
})

test('zone changes retain the same channel and roster, and compact frames never publish UI changes', async () => {
  const a = student('a'),
    b = student('b'),
    ch = new FakeChannel(),
    other = new FakeChannel(),
    frames: Player[] = []
  let publications = 0
  const host = new CampusRoom(
    a,
    'one',
    () => {},
    () => {},
    () => {},
    () => {}
  )
  const guest = new CampusRoom(
    b,
    'two',
    () => {},
    () => {
      publications++
    },
    (p) => frames.push(p),
    () => {}
  )
  const world = {
    ...emptySnapshot,
    players: [a, b],
    contacts: [{ id: 'a', name: 'A', online: true, muted: false, relationship: 'friend' as const }],
  }
  guest.project(world)
  host.attach(ch as unknown as RealtimeChannel)
  guest.attach(other as unknown as RealtimeChannel)
  await Promise.resolve()
  a.zone = 'game_zone'
  a.position = [0, 0, 9]
  host.update(a)
  other.state.a = ch.state.a
  other.sync()
  await Promise.resolve()
  assert.ok(!('position' in (ch.state.a[0] as object)))
  const count = publications
  const payload = ch.sent.filter((e) => e.event === 'player_move').at(-1)!.payload as object
  const wire = JSON.parse(JSON.stringify(payload))
  assert.deepEqual(Object.keys(wire).sort(), [
    'activity',
    'playerId',
    'rotY',
    'seq',
    'session',
    'ts',
    'vx',
    'vy',
    'vz',
    'x',
    'y',
    'z',
    'zone',
  ])
  assert.equal(wire.zone, 'game_zone')
  assert.equal(wire.playerId, a.userId)
  assert.equal(wire.activity, 'idle')
  other.handlers.get('broadcastplayer_move')!({ payload })
  assert.equal(publications, count)
  assert.equal(frames.at(-1)?.zone, 'game_zone')
  assert.equal(guest.project(world).players.length, 2)
  assert.equal(guest.project(world).contacts[0].online, true)
  await host.dispose()
  await guest.dispose()
})

test('a silent peer is marked offline at 12 s and restored only by a fresh packet from the same session', async (t) => {
  let ms = 1000
  t.mock.method(performance, 'now', () => ms)
  const a = student('a'),
    b = student('b'),
    channel = new FakeChannel()
  const frames: Player[] = [],
    departures: string[] = []
  const room = new CampusRoom(
    a,
    'a1',
    () => {},
    () => {},
    (p) => frames.push(p),
    () => {},
    (id) => departures.push(id)
  )
  const world = {
    ...emptySnapshot,
    players: [a, b],
    contacts: [{ id: 'b', name: 'B', muted: false, online: true, relationship: 'friend' as const }],
  }
  room.project(world)
  channel.state.b = [{ ...b, session: 'b1', seq: 1 }]
  room.attach(channel as unknown as RealtimeChannel)
  await Promise.resolve()
  const receive = channel.handlers.get('broadcastplayer_move')!
  const frame = {
    playerId: 'b',
    session: 'b1',
    ts: 9,
    seq: 2,
    activity: 'walk',
    zone: 'courtyard',
    x: 2,
    y: 0,
    z: 2,
    rotY: 0.5,
    vx: 2,
    vy: 0,
    vz: 2,
  }
  receive({ payload: frame })
  ms += 11999
  room.tick()
  assert.equal(room.project(world).players.length, 2)
  ms++
  room.tick()
  channel.sync()
  await Promise.resolve()
  assert.equal(room.project(world).contacts[0].online, false)
  assert.equal(room.project(world).players.length, 1)
  assert.deepEqual(departures, [])
  for (const packet of [
    frame,
    { ...frame, playerId: 'a', session: 'a1', seq: 42 },
    { ...frame, session: 'old', seq: 43 },
    { ...frame, seq: 3, x: NaN },
  ])
    receive({ payload: packet })
  assert.equal(frames.length, 1)
  assert.equal(room.project(world).players.length, 1)
  receive({ payload: { ...frame, seq: 3, activity: 'jump', vy: 4.1, y: 0.5 } })
  assert.equal(room.project(world).contacts[0].online, true)
  assert.equal(frames.at(-1)?.animState, 'jump')
  assert.equal(frames.at(-1)?.vy, 4.1)
  await room.dispose()
})

test('idle turns are sent promptly and resume requests one current snapshot without replaying hidden movement', async (t) => {
  let ms = 100
  t.mock.method(performance, 'now', () => ms)
  const a = student('a'),
    ch = new FakeChannel()
  const room = new CampusRoom(
    a,
    'session',
    () => {},
    () => {},
    () => {},
    () => {}
  )
  room.attach(ch as unknown as RealtimeChannel)
  await Promise.resolve()
  room.update(a)
  ch.sent = []
  ms += 75
  a.rotationY = 1.2
  room.update(a)
  assert.equal(ch.sent.length, 1)
  assert.equal((ch.sent[0].payload as { rotY: number }).rotY, 1.2)
  room.pause()
  ch.sent = []
  for (let i = 0; i < 30; i++) {
    ms += 100
    a.position[0] = i
    room.update(a)
    room.tick()
  }
  assert.equal(ch.sent.length, 0)
  room.recover()
  const sent = ch.sent.filter((m) => m.event === 'player_move')
  assert.equal(sent.length, 1)
  assert.equal((sent[0].payload as { x: number }).x, 29)
  assert.equal(ch.sent.at(-1)?.event, 'request_snapshot')
  await room.dispose()
})
