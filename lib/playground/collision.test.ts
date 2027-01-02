import assert from 'node:assert/strict'
import test from 'node:test'
import { bounds, clearAt, gameDoor, nearestSlot, slots, surfaceHeight } from './collision.ts'
import { distance, type CampusGroup } from './types.ts'

test('the entry plaza and arcade trigger are clear inside the new perimeter', () => {
  assert.equal(bounds, 50)
  for (let x = -8; x <= 8; x++) {
    for (let z = 22; z <= 28; z++) assert.ok(clearAt(x, z, []))
  }
  for (const side of [-1, 1]) {
    assert.ok(clearAt(side * 50, 0, []))
    assert.ok(clearAt(0, side * 50, []))
    assert.ok(!clearAt(side * 50.01, 0, []))
    assert.ok(!clearAt(0, side * 50.01, []))
  }
  assert.ok(clearAt(gameDoor[0], gameDoor[2], []))
  assert.ok(!clearAt(26, -22, []))
  assert.ok(!clearAt(0, 0, []))
})

test('all ten table footprints fit with every supported chair count', () => {
  assert.equal(slots.length, 10)
  for (const [i, a] of slots.entries()) {
    for (const b of slots.slice(i + 1)) assert.ok(distance(a, b) >= 9.5)
  }
  for (const seats of [4, 5, 6]) {
    const groups: CampusGroup[] = []
    for (const [i, p] of slots.entries()) {
      assert.equal(nearestSlot(p, groups, seats), i)
      groups.push({
        id: String(i),
        slot: i,
        seats,
        name: 'Study',
        topic: '',
        adminId: String(i),
        members: [],
        requests: [],
        requested: false,
      })
    }
    assert.equal(nearestSlot([0, 0, 25], groups, seats), undefined)
  }
})

test('the bridge crosses the pond without allowing walks on water', () => {
  for (let x = -23; x <= -5; x += 0.25) assert.ok(clearAt(x, -29, []))
  assert.ok(!clearAt(-14, -32, []))
  assert.ok(surfaceHeight(-14, -29) > surfaceHeight(-21, -29))
})
