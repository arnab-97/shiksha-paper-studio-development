import assert from 'node:assert/strict'
import test from 'node:test'
import { fallbackPipTips, generalPipTips, getPipSignals, validPipTips } from './student-pip'

test('missing or invalid marks never become a low result', () => {
  for (const [score, total] of [[null, 100], [null, null], [0, 0], [101, 100], [-1, 100], [NaN, 100]]) {
    assert.equal(getPipSignals(score, total, false, 0).result, 'not available')
  }
  assert.equal(getPipSignals(0, 100, false, 0).result, 'review the basics')
})

test('different performance and activity produce different actionable suggestions', () => {
  const noHistory = fallbackPipTips(getPipSignals(null, null, false, 0))
  const recentPractice = fallbackPipTips(getPipSignals(68, 100, false, 1))
  const strongResult = fallbackPipTips(getPipSignals(92, 100, true, 2))
  assert.deepEqual(noHistory, generalPipTips)
  assert.match(recentPractice[0], /explain a step/)
  assert.match(recentPractice[1], /After practising/)
  assert.match(strongResult[0], /trickier version/)
  assert.match(strongResult[2], /After handing in work/)
})

test('only complete, distinct, plain-text tip sets are accepted', () => {
  assert.deepEqual(validPipTips(generalPipTips), generalPipTips)
  assert.equal(validPipTips(generalPipTips.slice(0, 3)), null)
  assert.equal(validPipTips([...generalPipTips.slice(0, 3), generalPipTips[0].toUpperCase() + '!']), null)
  assert.equal(validPipTips([...generalPipTips.slice(0, 3), 'Read the tip at https://example.com right now.']), null)
})
