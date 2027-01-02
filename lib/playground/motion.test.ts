import assert from 'node:assert/strict'
import test from 'node:test'
import { RemoteMotionBuffer, type RemotePose } from './motion.ts'
import type { Player } from './types.ts'

const player = (x: number, version: number, overrides?: Partial<Player>): Player => ({
  userId: 'friend', displayName: 'Friend', gender: 'neutral', level: 1, petType: null, petNickname: null,
  position: [x, 0, 0], rotationY: 0, animState: 'walk', seatedGroupId: null, updatedAt: version, ...overrides,
})
const pose = (): RemotePose => ({ x: 0, y: 0, z: 0, yaw: 0, mode: 'idle', generation: 0 })

test('interpolates using local arrival times and the shortest yaw arc', () => {
  const buffer = new RemoteMotionBuffer(), out = pose()
  buffer.push(player(0, 19_000, { rotationY: 3.1 }), 100)
  buffer.push(player(1, 19_080, { rotationY: -3.1 }), 180)
  assert.equal(buffer.read(260, out), true)
  assert.equal(out.x, .5)
  assert.ok(Math.abs(out.yaw - Math.PI) < .001)
})

test('caps extrapolation and holds the peer instead of pruning on silence', () => {
  const buffer = new RemoteMotionBuffer(), out = pose()
  buffer.push(player(0, 1), 0)
  buffer.push(player(3, 2), 100)
  buffer.read(350, out)
  const before = out.x
  buffer.read(470, out)
  assert.ok(out.x > before && out.x < 4.2)
  const stopped = out.x
  assert.equal(buffer.read(24_000, out), true)
  assert.equal(out.x, stopped)
})

test('ignores stale data and snaps across teleports without bridging the gap', () => {
  const buffer = new RemoteMotionBuffer(), out = pose()
  buffer.push(player(1, 2), 10)
  buffer.push(player(0, 1), 50)
  buffer.read(180, out)
  assert.equal(out.x, 1)
  const previous = out.generation
  buffer.push(player(20, 3), 210)
  buffer.read(210, out)
  assert.equal(out.x, 20)
  assert.notEqual(out.generation, previous)
})

test('a stationary seat transition ends prediction', () => {
  const buffer = new RemoteMotionBuffer(), out = pose()
  buffer.push(player(0, 1), 0)
  buffer.push(player(1, 2), 150)
  buffer.push(player(1.5, 3, { animState: 'sit', seatedGroupId: 'table' }), 300)
  buffer.read(1_000, out)
  assert.equal(out.mode, 'sit')
  assert.equal(out.x, 1.5)
})
