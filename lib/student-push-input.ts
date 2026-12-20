import { ECDH } from 'node:crypto'

const supportedHosts = new Set([
  'fcm.googleapis.com', 'updates.push.services.mozilla.com', 'push.services.mozilla.com', 'web.push.apple.com',
])

export function allowedPushEndpoint(value: unknown) {
  if (typeof value !== 'string' || value.length > 4096) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash || url.pathname === '/') return null
    const host = url.hostname
    if (!supportedHosts.has(host) && !/^[a-z0-9-]+\.notify\.windows\.com$/.test(host)) return null
    if (host === 'fcm.googleapis.com' && !url.pathname.startsWith('/fcm/send/')) return null
    if (host.endsWith('.mozilla.com') && !url.pathname.startsWith('/wpush/')) return null
    return url.href
  } catch { return null }
}

export function parseStudentSubscription(value: unknown) {
  if (!value || typeof value !== 'object' || !('endpoint' in value) || !('keys' in value)) return null
  const endpoint = allowedPushEndpoint(value.endpoint)
  const keys = value.keys
  if (!endpoint || !keys || typeof keys !== 'object' || !('p256dh' in keys) || !('auth' in keys)) return null
  const { p256dh, auth } = keys
  if (typeof p256dh !== 'string' || !/^[A-Za-z0-9_-]{87}$/.test(p256dh) || typeof auth !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(auth)) return null
  const publicKey = Buffer.from(p256dh, 'base64url')
  if (publicKey[0] !== 4 || publicKey.toString('base64url') !== p256dh || Buffer.from(auth, 'base64url').toString('base64url') !== auth) return null
  try { ECDH.convertKey(publicKey, 'prime256v1') } catch { return null }
  return { endpoint, p256dh, auth_key: auth }
}
