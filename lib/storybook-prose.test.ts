import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { appendProse, countProseWords, hasProseEnding, proseBrief, proseInput, storyProsePages } from './storybook-prose-format'
import { writeCheckedProse } from './storybook-prose-generation'
import { pagesSchema, plainText } from './storybook-schema'

const brief = proseBrief.parse({ language: 'English', format: 'funny mystery story', tone: 'playful', pointOfView: 'First person', readingLevel: 'Upper primary', range: 0, mustKeep: ['Cat named Mrrp', 'A singing moon'], exclusions: ['The moon is not the villain'], beats: ['Follow an echo', 'Find the hidden recorder'] })
const prose = Array.from({ length: 11 }, () => 'The detective followed the moonlight and listened to its tune.').join(' ')
const checked = { allowed: true, complete: true, faithful: true }
const defaults: Parameters<typeof writeCheckedProse>[0] = {
  brief, saved: '', deadline: 0, signal: new AbortController().signal,
  write: async (_saved, _repair, append) => { await append(prose); return 'stop' },
  review: async () => checked, protect: () => {}, checkpoint: async () => {}, phase: () => {}, classify: () => 'paused',
}

test('accepts one-word and multilingual ideas while reading old settings', () => {
  for (const idea of ['Rain', 'बारिश', 'বৃষ্টি', 'A singing চাঁদ']) assert.ok(proseInput.safeParse({ idea, language: '', tone: '', range: 0 }).success)
  assert.ok(!proseInput.safeParse({ idea: 'a'.repeat(1501), language: '', tone: '', range: 0 }).success)
  assert.ok(!proseInput.safeParse({ idea: 'Moon', language: '', tone: '', range: 0, readingLevel: 'administrator' }).success)
  assert.ok(!proseBrief.safeParse({ ...brief, exclusions: Array(9).fill('Repeat') }).success)
})

test('reconstructs poems, diaries, and comics with exact lines and blank breaks', () => {
  for (const text of [
    'Moon in a cup\nTin roof rattles\n\nA shadow blinks\nদূরের আলো',
    'सोमवार\nमुझे एक चिट्ठी मिली।\n\nमंगलवार\nमैंने उसका जवाब लिखा।',
    'Panel 1 — A library\nMrrp: Is anyone there?\n\nPanel 2 — From behind the shelf\nMoon: Only me!',
  ]) {
    const pages = storyProsePages(text, 4, () => randomUUID())
    assert.ok(pagesSchema.safeParse(pages).success)
    assert.equal(pages.map(page => plainText(page.doc)).join(''), text)
    assert.ok(pages[0].doc.content.some(node => node.type === 'paragraph' && node.content?.some(part => part.type === 'hardBreak')))
  }
})

test('keeps the complete original when paginating or returns no import', () => {
  const text = ('চাঁদ sings softly and Mrrp listens.\n\n').repeat(655)
  const pages = storyProsePages(text, 12, () => randomUUID())
  assert.ok(pages.length > 3)
  assert.ok(pagesSchema.safeParse(pages).success)
  assert.equal(pages.map(page => plainText(page.doc)).join(''), text)
  assert.deepEqual(storyProsePages(text, 1, () => randomUUID()), [])
  const longLine = 'a'.repeat(7999) + '🌙' + 'b'.repeat(7000)
  const longPages = storyProsePages(longLine, 2, () => randomUUID())
  assert.equal(longPages.map(page => plainText(page.doc)).join(''), longLine)
  assert.ok(longPages.every(page => !/[\uD800-\uDBFF]$/u.test(plainText(page.doc))))
})

test('appends against the last checkpoint without restarting the story', () => {
  const opening = 'The clouds parted and Mrrp stepped into the dark.'
  const saved = `${opening}\n\nThe moon began to sing. `
  assert.equal(appendProse(saved, `${saved.trim()}\n\nAt last, the recorder clicked.`), `${saved}\n\nAt last, the recorder clicked.`)
  assert.equal(appendProse(saved, `${opening}\n\nAt last, the recorder clicked.`), `${saved}\n\nAt last, the recorder clicked.`)
  assert.equal(appendProse(saved, opening.slice(0, 20)), saved)
  assert.ok(hasProseEnding('মিঁউ বাড়ি ফিরল।', 'story'))
  assert.ok(hasProseEnding('the roof holds the sky', 'haiku'))
  assert.ok(!hasProseEnding('And then the', 'story'))
})

test('only marks a complete and faithful response ready', async () => {
  assert.deepEqual(await writeCheckedProse(defaults), { text: prose, reason: null })
  assert.deepEqual(await writeCheckedProse({ ...defaults, review: async () => ({ ...checked, faithful: false }) }), { text: prose, reason: 'unfinished' })
  const limited = await writeCheckedProse({ ...defaults, write: async (_saved, _repair, append) => { await append(`${prose} ${prose}`); return 'limit' } })
  assert.equal(limited.reason, 'unfinished')
  assert.ok(countProseWords(limited.text) < 150)
})

test('tries one repair for a short response without marking the first attempt ready', async () => {
  const attempts: boolean[] = []
  const result = await writeCheckedProse({ ...defaults, deadline: Date.now() + 100_000, write: async (_saved, repair, append) => {
    attempts.push(repair)
    await append(repair ? prose : 'Mrrp heard the moon.')
    return 'stop'
  } })
  assert.deepEqual(attempts, [false, true])
  assert.deepEqual(result, { text: prose, reason: null })
})

test('keeps only reviewed checkpoints when a connection drops or safety filters trigger', async () => {
  const story = Array.from({ length: 27 }, () => 'Mrrp followed the echo and stopped to listen for it.').join(' ')
  const events: string[] = []
  const controller = new AbortController()
  const writer = { ...defaults, brief: { ...brief, range: 1 }, signal: controller.signal, deadline: Date.now() + 100_000,
    checkpoint: async (text: string) => { assert.ok(story.startsWith(text.trimEnd())); events.push('save') },
    review: async () => { events.push('review'); return checked },
  }
  const interrupted = await writeCheckedProse({ ...writer, write: async (_saved, _repair, append) => {
    await append(`${story} `)
    controller.abort()
    throw new Error('Connection dropped')
  } })
  assert.deepEqual(events, ['review', 'save'])
  assert.ok(interrupted.text.length > 0)
  assert.equal(interrupted.reason, 'paused')
  const rejected = await writeCheckedProse({ ...defaults, saved: 'A safe saved passage.', review: async () => ({ ...checked, allowed: false }) })
  assert.deepEqual(rejected, { text: 'A safe saved passage.', reason: 'safety' })
  const filtered = await writeCheckedProse({ ...defaults, write: async (_saved, _repair, append) => { await append(prose); return 'safety' } })
  assert.deepEqual(filtered, { text: '', reason: 'safety' })
})
