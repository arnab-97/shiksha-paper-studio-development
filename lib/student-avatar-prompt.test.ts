import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { avatarGenderChoices, isAvatarGender } from './student-avatar-options'
import { studentAvatarPrompt } from './student-avatar-prompt'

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
