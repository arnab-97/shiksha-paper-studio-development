import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { avatarGenderChoices, isAvatarGender } from './student-avatar-options'
import { avatarPreferenceSchema, avatarSketchInputSchema, studentAvatarPrompt } from './student-avatar-prompt'

test('uses distinct, explicit subjects across all art styles', () => {
  for (const style of ['storybook', 'cartoon', 'fantasy'] as const) {
    const visualNotes = 'Long hair, purple glasses, and a blue jacket'
    const prompts = avatarGenderChoices.map(({ value }) => studentAvatarPrompt(visualNotes, style, value))
    assert.equal(new Set(prompts).size, 4)
    assert.match(prompts[0], /^SUBJECT — No gender is selected/)
    assert.match(prompts[1], /^SUBJECT — The single subject is a boy\./)
    assert.match(prompts[2], /^SUBJECT — The single subject is a girl\./)
    assert.match(prompts[3], /^SUBJECT — The single subject is a nonbinary student\./)
    for (const prompt of prompts) assert.ok(prompt.endsWith(JSON.stringify(visualNotes)))
  }
})

test('keeps student notes separate and rejects values outside the preference list', () => {
  const notes = 'a girl with a yellow scarf'
  const prompt = studentAvatarPrompt(notes, 'cartoon', 'boy')
  assert.match(prompt, /keep the subject a boy/)
  assert.ok(prompt.endsWith(JSON.stringify(notes)))
  for (const { value } of avatarGenderChoices) assert.ok(isAvatarGender(value))
  for (const value of [null, {}, ['boy'], 'female', 'Boy']) assert.equal(isAvatarGender(value), false)
})

test('accepts the selected appearance directly in AI requests and normalizes multiline notes', () => {
  const input = { description: '  Round glasses\n and a blue scarf\t', style: 'storybook', consented: true }
  for (const { value } of avatarGenderChoices) {
    const parsed = avatarSketchInputSchema.parse({ ...input, gender: value })
    assert.equal(parsed.gender, value)
    assert.equal(parsed.description, 'Round glasses and a blue scarf')
  }
  assert.equal(avatarSketchInputSchema.parse(input).gender, undefined)
})

test('rejects invalid appearance, missing consent, and client-supplied owners', () => {
  const input = { description: 'A blue scarf', style: 'storybook', consented: true, gender: 'girl' }
  assert.equal(avatarSketchInputSchema.safeParse({ ...input, gender: 'other' }).success, false)
  assert.equal(avatarSketchInputSchema.safeParse({ ...input, consented: false }).success, false)
  assert.equal(avatarSketchInputSchema.safeParse({ ...input, student_id: 'another-account' }).success, false)
  assert.equal(avatarSketchInputSchema.safeParse({ ...input, description: 'A blue\u0000scarf' }).success, false)
  assert.equal(avatarPreferenceSchema.safeParse({ gender: 'girl', student_id: 'another-account' }).success, false)
})
