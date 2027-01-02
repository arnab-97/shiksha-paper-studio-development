import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, play, tick, matchSchema, bot, word, drawing, math, sentence, winners } from './arcade.ts'
import { buffers, pose, recordMotion } from './motion.ts'
import { playerFromProfile, type Player } from './types.ts'
import { newWorld, mutate } from './world.ts'
import { locate } from './proximity.ts'
import { lounge, nearbySeats } from './seats.ts'
import { clearAt, stations, stationAt } from './collision.ts'
import { questions } from './games.ts'
const user = (userId: string) => ({
  userId,
  gender: 'neutral' as const,
  petType: null,
  petNickname: null,
  displayName: userId,
  level: 1,
})
for (const code of ['', 'ABC123'])
  for (let game = 0; game < 7; game++)
    test(`${code ? 'wire round trip' : 'solo'}: ${stations[game][0]}`, () => {
      let g = createGame(game, ['a', code ? 'b' : 'bot'], code)
      function sync() {
        if (code) g = matchSchema.parse(JSON.parse(JSON.stringify(g)))
      }
      if (!code) {
        const probe = structuredClone(g)
        probe.turn = 1
        bot(probe)
        matchSchema.parse(probe)
      }
      switch (game) {
        case 0:
          for (const q of questions) {
            play(g, 0, q.answer)
            sync()
            play(g, 1, 0)
          }
          break
        case 1:
          for (let j = 0; j < 4; j++) {
            play(g, 0, 1)
            sync()
            play(g, 1, 2)
          }
          break
        case 2:
          play(g, 0, sentence(g))
          sync()
          play(g, 1, sentence(g))
          break
        case 3:
          for (let j = 0; j < 10; j++) {
            play(g, 0, String(math(g.seed + g.steps[0])[1]))
            sync()
          }
          break
        case 4:
          for (let n = 0; n < 8; n++) {
            g.board.forEach((v, j) => {
              if (v === n) play(g, 0, j)
            })
            sync()
          }
          break
        case 5:
          for (let j = 0; j < 5; j++) {
            play(g, 0, word(g)[0])
            sync()
            tick(g, 3)
          }
          break
        case 6:
          play(g, 0, [0, 2, 3, 4, 5, 6])
          sync()
          assert.equal(g.lines.length, 1)
          tick(g, 46)
          tick(g, 3)
          assert.equal(g.turn, 1)
          play(g, 0, drawing(g)[0])
          tick(g, 3)
      }
      assert.equal(g.phase, 'finished')
      assert.deepEqual(winners(g), [0])
    })
test('receiver interpolation crosses the yaw seam and stops predicting after 250ms', () => {
  const p: Player = { ...playerFromProfile(user('p')), position: [0, 0, 0], arrival: 100, rotationY: 3.1, vx: 40 }
  recordMotion(p)
  p.arrival = 170
  p.position = [1, 0, 0]
  p.rotationY = -3.1
  recordMotion(p)
  assert.equal(pose(p, 255).position[0], 0.5)
  assert.ok(Math.abs(pose(p, 255).rotationY) > 3.13)
  assert.deepEqual(pose(p, 540), pose(p, 1200))
  assert.ok(pose(p, 540).position[0] < 2)
  p.position = [12, 0, 0]
  p.arrival = 250
  recordMotion(p)
  assert.equal(buffers.get('p')?.length, 1)
})
test('each cabinet is solid and has an accessible interaction mat', () => {
  stations.forEach(([, x, z, a], i) => {
    assert.equal(clearAt(x, z, [], 'game_zone'), false)
    const u = x + 2 * Math.sin(a),
      v = z + 2 * Math.cos(a)
    assert.ok(clearAt(u, v, [], 'game_zone'))
    assert.equal(stationAt([u, 0, v]), i)
  })
})
test('lounge locks are exclusive, zone specific and release on standing', () => {
  const w = newWorld(),
    roster = [user('a'), user('b')]
  w.players = roster.map((p) => ({ ...playerFromProfile(p), position: [6, 0, 6.4], zone: 'game_zone' }))
  const take = { kind: 'takeSeat' as const, claimedAt: 10, seatId: lounge[1].seatId }
  assert.equal(
    nearbySeats([6, 0, 6.4], [], 'courtyard').some((s) => s.seatId === take.seatId),
    false
  )
  for (const p of roster) mutate(w, p, roster, take, 10, () => '', true)
  assert.notEqual(w.players[0].seatId, w.players[1].seatId)
  mutate(w, roster[0], roster, { kind: 'standUp' }, 11, () => '', true)
  assert.equal(w.players[0].seatId, null)
})
test('proximity requires fresh, authentic same-zone receipts and does not commit motion', (t) => {
  const old = process.env.SUPABASE_JWT_SECRET
  process.env.SUPABASE_JWT_SECRET = crypto.randomUUID()
  t.after(() => {
    if (old) process.env.SUPABASE_JWT_SECRET = old
    else delete process.env.SUPABASE_JWT_SECRET
  })
  const roster = [user('a'), user('b')],
    base = newWorld()
  base.players = roster.map((p) => ({ ...playerFromProfile(p), position: [0, 0, 9], updatedAt: 0, sessionId: p.userId }))
  const proof = locate(
    structuredClone(base),
    'b',
    { proofs: [], location: { position: [0, 0, 9], zone: 'game_zone', proof: '' } },
    10000
  ).proof()!
  function send(value: string, zone: NonNullable<Player['zone']>, now = 11000) {
    const w = structuredClone(base)
    const ctx = locate(w, 'a', { proofs: [value], location: { position: [1, 0, 9], zone, proof: '' } }, now)
    mutate(w, roster[0], roster, { kind: 'chat', text: 'Hi', groupId: null }, now, () => '', false)
    assert.deepEqual(ctx.restore(w.players[0]).position, [0, 0, 9])
  }
  assert.throws(() => send(proof + 'a', 'game_zone'))
  assert.throws(() => send(proof, 'courtyard'))
  assert.throws(() => send(proof, 'game_zone', 16000))
  send(proof, 'game_zone')
})
