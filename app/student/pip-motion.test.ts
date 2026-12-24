import assert from 'node:assert/strict'
import test from 'node:test'
import { isChristmasSeason } from './christmas-season'
import { buddyIds } from './pip-buddies'
import { actionLength, blendBuddyPose, buddyPose, deskBuddyState, motionPreviews, postExamRestMs, travelPose } from './pip-motion'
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
  assert.ok(sample('owl', 'dragging', .07).wing > 0)
  assert.ok(Math.abs(sample('owl', 'dragging', .07).wing - sample('owl', 'dragging', .071).wing) < .02)
  assert.ok(sample('rabbit', 'landing', .2).height > 1)
  assert.ok(sample('otter', 'post_exam_rest', .5).ripple > 0)
  assert.ok(Math.abs(sample('puppy', 'celebrate', .875).tail) > .5)
  assert.ok(Math.abs(sample('puppy', 'idle', .125).tail) <= .21)
})

test('all animals rest and sleep distinctly, with still reduced-motion poses', () => {
  for (const id of buddyIds) {
    const idle = sample(id, 'idle', 0)
    const rest = sample(id, 'post_exam_rest', 0)
    const sleep = sample(id, 'night_sleep', 0)
    assert.ok(sleep.eyeOpen < rest.eyeOpen)
    assert.ok(rest.eyeOpen < idle.eyeOpen)
    assert.ok(sleep.height < rest.height)
    assert.notEqual(sample(id, 'night_sleep', .7).height, sleep.height)
    assert.equal(sleep.ripple, 0)
    assert.deepEqual(sample(id, 'night_sleep', 0, true), sample(id, 'night_sleep', 1, true))
    assert.deepEqual(blendBuddyPose(idle, sleep, 0), idle)
    assert.deepEqual(blendBuddyPose(idle, sleep, 1), sleep)
    const halfway = blendBuddyPose(idle, sleep, .5)
    assert.ok(halfway.headY < idle.headY && halfway.headY > sleep.headY)
  }
})

test('travel beats land cleanly and short reactions settle without a final snap', () => {
  assert.equal(travelPose('rabbit', .4).lift, 0)
  assert.ok(travelPose('rabbit', .2).lift > 20 && travelPose('rabbit', .6).lift > 20)
  assert.ok(travelPose('owl', .4).lift > travelPose('fox', .4).lift)
  for (const id of buddyIds) {
    assert.equal(travelPose(id, .8).lift, 0)
    assert.equal(travelPose(id, .8).distance, 1)
    const justBeforeTouchdown = buddyPose(id, 'idle', .8, .7999, 1, false)
    const touchdown = buddyPose(id, 'idle', .8, .8, 1, false)
    assert.ok(Math.abs(justBeforeTouchdown.height - touchdown.height) < .001)
    for (const state of ['rapid_tap', 'celebrate', 'petted'] as const) {
      const p = sample(id, state, actionLength[state] / 1000)
      assert.ok(Math.abs(p.x) + Math.abs(p.y) + Math.abs(Math.sin(p.yaw / 2)) + Math.abs(p.roll) < 1e-8)
    }
  }
  const spun = sample('puppy', 'rapid_tap', 1.15)
  assert.equal(spun.yaw, 2 * Math.PI)
  assert.equal(blendBuddyPose(spun, sample('puppy', 'idle', 0), .5).yaw, spun.yaw)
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

test('Study Desk sleeps from 10 PM inclusive to 6 AM exclusive in India time', () => {
  const bedtime = Date.parse('2026-12-23T16:30:00Z')
  const wakeUp = Date.parse('2026-12-24T00:30:00Z')
  for (const [time, state] of [[bedtime - 1, 'idle'], [bedtime, 'night_sleep'], [wakeUp - 1, 'night_sleep'], [wakeUp, 'idle']] as const) {
    assert.equal(deskBuddyState(time, false, null), state)
  }
  assert.equal(deskBuddyState(bedtime, true, bedtime), 'exam_focus')
  assert.equal(deskBuddyState(bedtime, false, bedtime), 'celebrate')
  assert.equal(deskBuddyState(bedtime, false, bedtime - actionLength.celebrate), 'night_sleep')
  assert.equal(deskBuddyState(wakeUp, false, wakeUp - actionLength.celebrate + 1), 'celebrate')
  assert.equal(deskBuddyState(wakeUp, false, wakeUp - actionLength.celebrate), 'post_exam_rest')
  assert.equal(deskBuddyState(wakeUp, false, wakeUp - postExamRestMs), 'idle')
  assert.equal(deskBuddyState(wakeUp, false, wakeUp + 1), 'idle')
})

test('Christmas portraits use inclusive winter dates in India time', () => {
  assert.equal(isChristmasSeason(new Date('2026-12-14T18:29:59Z')), false)
  assert.equal(isChristmasSeason(new Date('2026-12-14T18:30:00Z')), true)
  assert.equal(isChristmasSeason(new Date('2027-01-01T18:29:59Z')), true)
  assert.equal(isChristmasSeason(new Date('2027-01-01T18:30:00Z')), false)
})
