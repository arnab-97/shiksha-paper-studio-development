import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { createMemoryDeck, createPattern, memoryReducer, memorySymbols, pickRiddle, riddles, startMemory } from './brain-break-games'

function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

test('riddles have one correct option, a hint, and no immediate repeat', () => {
  assert.equal(new Set(riddles.map(riddle => riddle.id)).size, riddles.length)
  for (const riddle of riddles) {
    assert.equal(new Set(riddle.choices).size, 4)
    assert.equal(riddle.choices.filter(choice => choice === riddle.answer).length, 1)
    assert.ok(riddle.hint.trim() && riddle.explanation.trim())
    const next = pickRiddle(riddle.id, () => 0)
    assert.notEqual(next.id, riddle.id)
    assert.ok(next.choices.includes(next.answer))
  }
})

test('generated patterns follow their stated rule and offer exactly one answer', () => {
  const random = seededRandom(12)
  const seen = new Set<string>()
  let previous: ReturnType<typeof createPattern>['rule'] | undefined
  for (let i = 0; i < 150; i++) {
    const round = createPattern(previous, random)
    assert.notEqual(round.rule, previous)
    previous = round.rule
    seen.add(round.rule)
    assert.equal(round.terms.length, 4)
    assert.equal(new Set(round.choices).size, 4)
    assert.ok(round.choices.every(choice => Number(choice) > 0))
    assert.equal(round.choices.filter(choice => choice === round.answer).length, 1)
    const sequence = [...round.terms, Number(round.answer)]
    const [a, b, c, d] = sequence.slice(1).map((term, i) => term - sequence[i])
    assert.equal(a, c)
    assert.equal(b, d)
    if (round.rule === 'alternate') {
      assert.ok(a > 0 && b > 0)
      assert.notEqual(a, b)
    } else {
      assert.equal(a, b)
      assert.ok(round.rule === 'add' ? a > 0 : a < 0)
    }
  }
  assert.equal(seen.size, 3)
})

test('memory decks have six pairs and replay starts a fresh round', () => {
  const random = seededRandom(54)
  const deck = createMemoryDeck(random)
  assert.equal(deck.length, 12)
  for (const symbol of memorySymbols) assert.equal(deck.filter(tile => tile === symbol).length, 2)
  const newDeck = createMemoryDeck(random)
  assert.notDeepEqual(deck, newDeck)
  assert.deepEqual(startMemory(newDeck), { deck: newDeck, open: [], matched: [], moves: 0, feedback: '' })
})

test('memory rejects repeated or rapid flips and conceals only mismatches', () => {
  const deck = [...memorySymbols, ...memorySymbols]
  const first = memoryReducer(startMemory(deck), { type: 'flip', index: 0 })
  assert.strictEqual(memoryReducer(first, { type: 'flip', index: 0 }), first)
  assert.strictEqual(memoryReducer(first, { type: 'flip', index: -1 }), first)
  assert.strictEqual(memoryReducer(first, { type: 'conceal' }), first)
  const mismatch = memoryReducer(first, { type: 'flip', index: 1 })
  assert.deepEqual(mismatch.open, [0, 1])
  assert.equal(mismatch.moves, 1)
  assert.strictEqual(memoryReducer(mismatch, { type: 'flip', index: 6 }), mismatch)
  const concealed = memoryReducer(mismatch, { type: 'conceal' })
  assert.deepEqual(concealed.open, [])
  assert.equal(concealed.moves, 1)
  assert.deepEqual(concealed.matched, [])
})

test('memory keeps matched tiles and completes after the sixth pair', () => {
  let state = startMemory([...memorySymbols, ...memorySymbols])
  for (let i = 0; i < memorySymbols.length; i++) {
    state = memoryReducer(state, { type: 'flip', index: i })
    state = memoryReducer(state, { type: 'flip', index: i + memorySymbols.length })
    assert.equal(state.moves, i + 1)
    assert.equal(state.matched.length, 2 * (i + 1))
    assert.deepEqual(state.open, [])
    assert.strictEqual(memoryReducer(state, { type: 'flip', index: i }), state)
  }
  assert.match(state.feedback, /all six pairs in 6 moves/)
})
