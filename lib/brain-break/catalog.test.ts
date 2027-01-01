import assert from 'node:assert/strict'
import test from 'node:test'
import { catalog, levelChallenge, levelsById, remix } from './catalog.ts'
import { fitsOdd, resolvePattern, riddleGuess, series, deckFor } from './rules.ts'
import { applyAction, newRound, replay, settleMemory } from './engine.ts'
import { browserProgress } from './progress-repository.ts'
import { canSkip, chapterOpen, decodeProgress, emptyProgress, levelStatus, mergeProgress, updateProgress } from './progress.ts'
import { games, levelId, newYear2027, type Action, type Stats } from './types.ts'

for (const game of games) test(`${game}: 50 core levels, 10 seasonal levels, and distinct valid rounds`, () => {
  const levels = catalog[game]
  const fingerprints = new Set<string>()
  assert.equal(levels.length, 60)
  assert.equal(new Set(levels.map(level => level.id)).size, 60)
  for (const [i, level] of levels.entries()) {
    const chapter = Math.floor(i / 10) + 1, index = i % 10 + 1
    assert.equal(level.id, levelId(game, chapter, index)); assert.equal(level.chapter, chapter)
    assert.equal(level.boss, index === 10)
    assert.equal(level.rounds.length, index !== 10 ? 1 : game === 'riddle' ? 3 : game === 'pattern' ? 5 : 2)
    if (level.game === 'riddle') for (const round of level.rounds) {
      assert.ok(round.prompt && round.fact && round.explanation && round.hints.every(Boolean))
      assert.ok(round.answers.length && round.answers.every(answer => riddleGuess(round, answer) === 'correct'))
      assert.ok(!fingerprints.has(round.prompt)); fingerprints.add(round.prompt)
    }
    if (level.game === 'pattern') for (const round of level.rounds) {
      const resolved = resolvePattern(round, 271)
      assert.ok(resolved.answer && resolved.answer !== 'undefined' && resolved.explanation && resolved.instruction)
      if (round.kind === 'series') assert.equal(series(round.rule, round.size ?? 6).terms[resolved.blank], resolved.answer)
      if (round.kind === 'odd') assert.equal(round.values.filter(value => !fitsOdd(round.rule, value)).length, 1)
      if (resolved.options.length) assert.equal(resolved.options.filter(option => option === resolved.answer).length, 1)
      const key = JSON.stringify([round.kind, resolved.tiles, resolved.blank]); assert.ok(!fingerprints.has(key), round.title); fingerprints.add(key)
    }
    if (level.game === 'memory') for (const wave of level.rounds) {
      assert.equal(wave.groups.length * wave.size, wave.columns * wave.rows, wave.title)
      assert.ok(wave.note && wave.peekMs > 0 && wave.columns <= 4 && wave.rows <= 6)
      assert.ok(wave.groups.every(group => group.length === wave.size && group.every(Boolean)))
      const faces = wave.groups.flatMap(group => [...new Set(group)])
      assert.equal(faces.length, new Set(faces).size, wave.title)
      assert.ok(wave.groups.length <= wave.three && wave.three < wave.two)
      const key = JSON.stringify(wave.groups); assert.ok(!fingerprints.has(key)); fingerprints.add(key)
      assert.deepEqual(deckFor(wave, 1), deckFor(wave, 1))
    }
  }
})

test('Each game has the same hidden challenge mix in both packs', () => {
  for (const game of games) {
    for (const [pack, counts] of [['core', [5, 10, 20, 15]], ['ny2027', [1, 2, 4, 3]]] as const) {
      const levels = catalog[game].filter(level => level.pack === pack)
      assert.deepEqual(['easy', 'moderate', 'hard', 'tricky'].map(band => levels.filter(level => levelChallenge(level) === band).length), counts)
    }
  }
})

test('Later puzzles require more deduction without showing the sequence rule', () => {
  const riddle = levelsById.get('riddle-40')!
  assert.equal(riddle.game, 'riddle')
  assert.equal(riddleGuess(riddle.rounds[0], '75 degrees'), 'correct')
  assert.equal(riddleGuess(riddle.rounds[0], '90 degrees'), 'retry')
  const scale = levelsById.get('riddle-42')!
  assert.equal(scale.game, 'riddle')
  assert.equal(riddleGuess(scale.rounds[0], 'two weighings'), 'correct')

  const starter = levelsById.get('pattern-01')!, tricky = levelsById.get('pattern-36')!
  assert.equal(starter.game, 'pattern')
  assert.equal(tricky.game, 'pattern')
  const first = resolvePattern(starter.rounds[0], 1)
  assert.equal(first.instruction, 'Find the next term.')
  assert.equal(first.options.length, 4)
  assert.equal(resolvePattern(tricky.rounds[0], 1).options.length, 0)
})

test('7 of 10 with three attempted skips advances a chapter, but skipped levels are not clears', () => {
  let progress = emptyProgress
  const stats: Stats = { stars: 2, score: 90, timeMs: 1000, moves: 5, accuracy: 90, hints: 1 }
  assert.equal(levelStatus(progress, catalog.riddle[1], false), 'locked')
  for (const level of catalog.riddle.slice(0, 10)) {
    assert.equal(levelStatus(progress, level, false), 'unlocked')
    progress = updateProgress(progress, level, 'attempt')
    if ([1, 3, 6].includes(level.number)) {
      assert.ok(canSkip(progress, level, false))
      progress = updateProgress(progress, level, 'skip')
    } else progress = updateProgress(progress, level, stats)
    if (level.number === 9) assert.equal(chapterOpen(progress, 'riddle', 2, false), false)
  }
  assert.ok(chapterOpen(progress, 'riddle', 2, false))
  assert.equal(progress.levels['riddle-01'].bestStars, 0)
  assert.deepEqual(decodeProgress(JSON.stringify(progress)), progress)
  assert.deepEqual(decodeProgress('{bad'), emptyProgress)
  assert.deepEqual(mergeProgress(progress, emptyProgress), progress)
})

test('Device repository separates profiles and handles unavailable or corrupt storage', async () => {
  const data = new Map<string, string>()
  const existing = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const level = catalog.riddle[0]
  let blocked = false
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: {
    getItem(key: string) { if (blocked) throw new Error('Blocked'); return data.get(key) ?? null },
    setItem(key: string, value: string) { if (blocked) throw new Error('Blocked'); data.set(key, value) },
  } } })
  try {
    const first = browserProgress('first')
    await first.save(progress => updateProgress(progress, level, 'attempt'))
    assert.equal((await browserProgress('first').load()).levels[level.id].attempts, 1)
    assert.deepEqual(await browserProgress('second').load(), emptyProgress)
    data.set('brain-break:v1:second', '{broken')
    assert.deepEqual(await browserProgress('second').load(), emptyProgress)
    blocked = true
    const saved = await first.save(progress => updateProgress(progress, level, 'attempt'))
    assert.equal(saved.levels[level.id].attempts, 2)
    assert.equal(first.available(), false)
  } finally {
    if (existing) Object.defineProperty(globalThis, 'window', existing)
    else Reflect.deleteProperty(globalThis, 'window')
  }
})

test('New Year pack opens and closes at the exact 2027 IST boundaries', () => {
  const dates = ['2026-12-31T18:29:59Z', '2026-12-31T18:30:00Z', '2027-01-31T18:29:59Z', '2027-01-31T18:30:00Z', '2028-01-02T00:00:00Z']
  assert.deepEqual(dates.map(date => newYear2027(Date.parse(date))), [false, true, true, false, false])
})

test('The correct numeric choice has no fixed rank among distractors', () => {
  const level = levelsById.get('pattern-01')!
  assert.equal(level.game, 'pattern')
  const ranks = new Set(Array.from({ length: 128 }, (_, seed) => {
    const { options, answer } = resolvePattern(level.rounds[0], seed)
    return options.filter(option => Number(option) < Number(answer)).length
  }))
  assert.equal(ranks.size, 4)
})

test('Seeded sprints are reproducible and offer one valid choice per puzzle', () => {
  for (let seed = 1; seed <= 128; seed++) {
    const level = remix('pattern', seed)
    assert.deepEqual(level, remix('pattern', seed))
    if (level.game === 'pattern') for (const pattern of level.rounds) {
      const resolved = resolvePattern(pattern, seed)
      assert.equal(pattern.kind, 'series')
      const candidates = resolved.options.filter(option => {
        const terms = resolved.tiles.map((term, i) => Number(i === resolved.blank ? option : term))
        const gaps = terms.slice(1).map((term, i) => term - terms[i])
        switch (pattern.rule[0]) {
          case 'step': return gaps.every(gap => gap === gaps[0])
          case 'multiply': return terms.slice(1).every((term, i) => term / terms[i] === terms[1] / terms[0])
          case 'interleave': return terms[2] - terms[0] === terms[4] - terms[2] && terms[3] - terms[1] === terms[5] - terms[3] && terms[2] - terms[0] === terms[1] - terms[3]
          case 'growing': return gaps.slice(1).every((gap, i) => gap - gaps[i] === gaps[1] - gaps[0])
          case 'alternate': return gaps.every((gap, i) => gap === gaps[i % 2])
          default: return false
        }
      })
      assert.deepEqual(candidates, [resolved.answer])
    }
  }
})

test('Guess normalisation, counted hints, wrong guesses, and gauntlet replay are canonical', () => {
  const level = levelsById.get('riddle-10')!
  assert.equal(level.game, 'riddle')
  assert.equal(riddleGuess(level.rounds[0], 'The stamps!'), 'correct')
  assert.equal(riddleGuess(level.rounds[0], 'satmp'), 'close')
  const trace: Action[] = [{ kind: 'hint' }, { kind: 'guess', value: 'satmp' }, ...level.rounds.map(round => ({ kind: 'guess' as const, value: round.answers[0] }))]
  assert.deepEqual(replay(level, 9, trace, 4000), { stars: 2, score: 75, accuracy: 75, timeMs: 4000, moves: 0, hints: 1 })
  assert.equal(replay(level, 9, trace.slice(0, -1), 4000), null)
})

test('Memory replays validate card positions, settle shifts, and score multi-wave matches', () => {
  const level = levelsById.get('memory-50')!
  assert.equal(level.game, 'memory')
  const seed = 119, trace: Action[] = []
  let state = newRound(level, seed)
  assert.equal(applyAction(level, seed, state, { kind: 'flip', index: 100 }), null)
  for (const [index, wave] of level.rounds.entries()) {
    const deck = deckFor(wave, seed + index * 97)
    for (let group = 0; group < wave.groups.length; group++) deck.forEach((card, index) => { if (card.group === group) trace.push({ kind: 'flip', index }) })
  }
  for (const action of trace) state = applyAction(level, seed, settleMemory(state), action)!
  assert.equal(state.status, 'complete')
  assert.equal(replay(level, seed, trace, 20000)?.stars, 3)
})
