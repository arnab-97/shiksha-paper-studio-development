import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceMotion, buffers, pose, recordMotion } from './motion.ts'
import { playerFromProfile, type Player } from './types.ts'

function runner(userId: string): Player {
  return {
    ...playerFromProfile({ userId, displayName: 'Runner', gender: 'neutral', level: 1, petType: 'puppy', petNickname: 'Buddy' }),
    position: [0, 0, 0],
    zone: 'courtyard',
    arrival: 1000,
    ts: 100,
    animState: 'run',
    vx: 6.7,
    vy: 0,
    vz: 0,
  }
}

test('a burst after a gap is bounded per frame and short extrapolation settles within 180 ms', () => {
  const p = runner('late')
  recordMotion(p)
  const predicted = pose(p, 1300)
  assert.equal(predicted.animState, 'idle')
  assert.ok(predicted.position[0] > 0 && predicted.position[0] < 0.7)
  assert.deepEqual(pose(p, 1800), predicted)
  recordMotion({ ...p, ts: 1000, arrival: 1900, position: [6, 0, 0] })
  let displayed = predicted
  for (let i = 0; i < 90; i++) {
    const next = advanceMotion(displayed, 1900 + (i * 1000) / 60, 1 / 60)
    assert.ok(Math.abs(next.position[0] - displayed.position[0]) <= 10 / 60 + 1e-6)
    displayed = next
  }
  assert.ok(displayed.position[0] > 6)
  assert.ok((displayed.speed ?? 1) < 0.01)
})
test('14 Hz jittered samples animate continuously at 30, 60 and 120 fps and snap only across a zone or large displacement', () => {
  for (const fps of [30, 60, 120]) {
    const p = runner('fps' + fps)
    recordMotion(p)
    let displayed = p,
      index = 1,
      travel = 0
    for (let i = 1; i <= fps * 2; i++) {
      const now = 1000 + (i * 1000) / fps
      const t = (index * 1000) / 14
      const arrival = 1000 + t + (index % 2 ? 15 : -12)
      if (arrival <= now) {
        recordMotion({ ...p, arrival, ts: 100 + t, position: [(6.7 * t) / 1000, 0, 0] })
        index++
      }
      const next = advanceMotion(displayed, now, 1 / fps)
      if (i > fps / 3) {
        assert.ok(next.position[0] > displayed.position[0])
        assert.ok((next.speed ?? 0) > 2)
      }
      travel = next.position[0]
      displayed = next
    }
    assert.ok(Math.abs(travel - 12.45) < 0.25)
    assert.ok((buffers.get(p.userId)?.length ?? 0) <= 10)
    assert.equal(recordMotion({ ...p, position: [13, 0, 1], arrival: 3100, zone: 'game_zone' }), true)
    assert.equal(recordMotion({ ...p, position: [-5, 0, 2], arrival: 3200, zone: 'game_zone' }), true)
  }
})
