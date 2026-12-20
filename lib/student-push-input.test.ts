import assert from 'node:assert/strict'
import { createECDH, randomBytes } from 'node:crypto'
import test from 'node:test'
import { allowedPushEndpoint, parseStudentSubscription } from './student-push-input'

const supported = 'https://fcm.googleapis.com/fcm/send/device-token'

test('only accepts HTTPS endpoints on supported providers', () => {
  for (const endpoint of [supported, 'https://web.push.apple.com/a-token', 'https://updates.push.services.mozilla.com/wpush/v2/a-token', 'https://wns2.notify.windows.com/w/?token=abc']) {
    assert.equal(allowedPushEndpoint(endpoint), endpoint)
  }
  for (const endpoint of ['http://fcm.googleapis.com/fcm/send/a', 'https://fcm.googleapis.com:444/fcm/send/a', 'https://user@fcm.googleapis.com/fcm/send/a', 'https://fcm.googleapis.com.example.com/fcm/send/a', 'https://example.com/?url=https://fcm.googleapis.com', 'https://127.0.0.1/push', 'https://fcm.googleapis.com/fcm/send/a#anchor', 'https://fcm.googleapis.com/other']) {
    assert.equal(allowedPushEndpoint(endpoint), null)
  }
})

test('validates browser keys without accepting privileged subscription fields', () => {
  const curve = createECDH('prime256v1')
  curve.generateKeys()
  const p256dh = curve.getPublicKey().toString('base64url')
  const auth = randomBytes(16).toString('base64url')
  const input = { endpoint: supported, keys: { p256dh, auth }, student_id: 'ignored', created_at: 'ignored' }
  assert.deepEqual(parseStudentSubscription(input), { endpoint: supported, p256dh, auth_key: auth })
  assert.equal(parseStudentSubscription({ ...input, keys: { p256dh, auth: 'short' } }), null)
  assert.equal(parseStudentSubscription({ ...input, keys: { p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64)]).toString('base64url'), auth } }), null)
})
