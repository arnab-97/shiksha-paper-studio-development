import assert from 'node:assert/strict'
import test from 'node:test'
import { isChristmasSeason } from './christmas-season'
import { buddyIds } from './pip-buddies'
import { buddyPose, deskBuddyState, motionPreviews, travelPose } from './pip-motion'
import { travelFrames } from './pip-perches'

const sample = (animal: Parameters<typeof buddyPose>[0], state: Parameters<typeof buddyPose>[1], seconds: number, calm = false) => buddyPose(animal, state, seconds, 1, 1, calm)

test('each animal has finite, distinct motion and a calm alternative', () => {
  assert.equal(buddyIds.length, 5)
  const zoomies = new Set(buddyIds.map(id => JSON.stringify(sample(id, 'rapid_tap', .43))))
  assert.equal(zoomies.size, 5)
  for (const id of buddyIds) for (const [, state] of motionPreviews) {
    assert.ok(Object.values(sample(id, state, .37)).every(Number.isFinite))
    const calm = sample(id, state, .37, true)
    assert.equal(calm.yaw, 0)
    assert.equal(calm.hind, 0)
    assert.equal(calm.ripple, 0)
  }
})

test('fox rebounds, owl flaps, rabbit overshoots, otter ripples, and puppy wags', () => {
  assert.equal(sample('fox', 'landing', 0).height, .85)
  assert.ok(Math.abs(sample('fox', 'landing', .1).height - 1.08) < .01)
  assert.ok(sample('owl', 'dragging', 0).wing < 0)
  assert.ok(sample('owl', 'dragging', .09).wing > 0)
  assert.ok(sample('rabbit', 'landing', .2).height > 1)
  assert.ok(sample('otter', 'post_exam_rest', .5).ripple > 0)
  assert.ok(sample('puppy', 'celebrate', .025).tail > .5)
  assert.ok(sample('puppy', 'idle', .125).tail < .25)
})

test('perch paths start and end on target and remain in viewport', () => {
  const box = { left: 10, top: 25, width: 64, height: 64 } as DOMRect
  const bounds = { left: 10, top: 12, right: 330, bottom: 600 } as DOMRect
  const end = { left: 266, top: 12, label: 'English Grammar' }
  for (const id of buddyIds) {
    assert.deepEqual(travelPose(id, 0), { distance: 0, lift: 0, gait: 0 })
    assert.deepEqual(travelPose(id, 1), { distance: 1, lift: 0, gait: 0 })
    const frames = travelFrames(id, box, end, bounds)
    assert.equal(frames.at(-1)?.translate, '0px 0px')
    for (const frame of frames) {
      const [x, y] = String(frame.translate).split(' ').map(parseFloat)
      assert.ok(x + end.left >= bounds.left && x + end.left + box.width <= bounds.right)
      assert.ok(y + end.top >= bounds.top && y + end.top + box.height <= bounds.bottom)
    }
  }
})

test('Study Desk selects context and inclusive winter dates in India time', () => {
  const night = Date.parse('2026-12-23T16:15:00Z')
  assert.equal(deskBuddyState(night, false, null), 'night_sleep')
  assert.equal(deskBuddyState(night, true, night - 7000), 'exam_focus')
  assert.equal(deskBuddyState(night, false, night - 7000), 'celebrate')
  assert.equal(deskBuddyState(night, false, night - 8000), 'post_exam_rest')
  assert.equal(deskBuddyState(night, false, night - 720_000), 'night_sleep')
  assert.equal(isChristmasSeason(new Date('2026-12-14T18:29:59Z')), false)
  assert.equal(isChristmasSeason(new Date('2026-12-14T18:30:00Z')), true)
  assert.equal(isChristmasSeason(new Date('2027-01-01T18:29:59Z')), true)
  assert.equal(isChristmasSeason(new Date('2027-01-01T18:30:00Z')), false)
})
