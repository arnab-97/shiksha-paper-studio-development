import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { isChristmasSeason } from './christmas-season'

test('starts at midnight on December 15 in the school timezone', () => {
  assert.equal(isChristmasSeason(new Date('2026-12-14T18:29:59.999Z')), false)
  assert.equal(isChristmasSeason(new Date('2026-12-14T18:30:00.000Z')), true)
})

test('stays active through the New Year rollover and all of January 1', () => {
  assert.equal(isChristmasSeason(new Date('2026-12-31T18:29:59.999Z')), true)
  assert.equal(isChristmasSeason(new Date('2026-12-31T18:30:00.000Z')), true)
  assert.equal(isChristmasSeason(new Date('2027-01-01T18:29:59.999Z')), true)
  assert.equal(isChristmasSeason(new Date('2027-01-01T18:30:00.000Z')), false)
})

test('repeats annually and is off the rest of the year', () => {
  assert.equal(isChristmasSeason(new Date('2027-07-10T12:00:00.000Z')), false)
  assert.equal(isChristmasSeason(new Date('2027-12-25T12:00:00.000Z')), true)
})
