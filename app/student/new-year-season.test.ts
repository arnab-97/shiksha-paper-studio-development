import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { isNewYearSeason } from './new-year-season'

test('starts at midnight on January 1 in India time', () => {
  assert.equal(isNewYearSeason(new Date('2026-12-31T18:29:59.999Z')), false)
  assert.equal(isNewYearSeason(new Date('2026-12-31T18:30:00.000Z')), true)
})

test('includes all of January 31 and ends at February 1 in India time', () => {
  assert.equal(isNewYearSeason(new Date('2027-01-31T18:29:59.999Z')), true)
  assert.equal(isNewYearSeason(new Date('2027-01-31T18:30:00.000Z')), false)
})

test('repeats annually and is off the rest of the year', () => {
  assert.equal(isNewYearSeason(new Date('2027-07-10T12:00:00.000Z')), false)
  assert.equal(isNewYearSeason(new Date('2027-12-25T12:00:00.000Z')), false)
  assert.equal(isNewYearSeason(new Date('2028-01-15T12:00:00.000Z')), true)
})
