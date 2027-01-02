import assert from 'node:assert/strict'
import test from 'node:test'
import { playerFromProfile, savedCompanion } from './types.ts'

test('maps the five saved IDs case-insensitively and uses the Study Desk defaults', () => {
  for (const [id, label] of [['FOX', 'Pip'], ['oWl', 'Olive'], ['Rabbit', 'Clover'], ['OTTER', 'Pebble'], ['Puppy', 'Puppy']]) {
    assert.deepEqual(savedCompanion(id, '  '), { petType: id.toLowerCase(), petNickname: label })
  }
  assert.deepEqual(savedCompanion('fox', ' Foxy '), { petType: 'fox', petNickname: 'Foxy' })
  assert.deepEqual(savedCompanion(null, 'No saved buddy'), { petType: null, petNickname: null })
  assert.deepEqual(savedCompanion('dog', 'Legacy projection'), { petType: null, petNickname: null })
})

test('the online player record retains the canonical buddy and nickname', () => {
  const pet = savedCompanion('puppy', 'Toast')
  const player = playerFromProfile({ userId: 'student', displayName: 'Test Student', gender: 'neutral', level: 3, ...pet })
  assert.equal(player.petType, 'puppy')
  assert.equal(player.petNickname, 'Toast')
  const [x, y, z] = player.position
  assert.ok(x >= -8 && x <= 8 && z >= 22 && z <= 28)
  assert.equal(y, 0)
  assert.equal(player.rotationY, Math.PI)
})
