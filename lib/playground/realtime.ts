import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { createHmac } from 'node:crypto'

export function playgroundChannel(studentId: string, topic: unknown) {
  const secret = process.env.SUPABASE_JWT_SECRET
  if (!secret || typeof topic !== 'string' || !/^playground:[a-f0-9-]{36}$/.test(topic)) return null
  const now = Math.floor(Date.now() / 1000)
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const claims = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ aud: 'authenticated', sub: studentId, role: 'playground_listener', iat: now, exp: now + 540 })}`
  const signature = createHmac('sha256', secret).update(claims).digest('base64url')
  return { topic, token: `${claims}.${signature}` }
}

// A browser reporting a leave must never be able to evict a classmate.
// Observe the same private room once, without tracking a server-side player.
export async function confirmedDeparture(
  ticket: NonNullable<ReturnType<typeof playgroundChannel>>,
  observer: string,
  peerId: string
) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key || observer === peerId) return false
  const client = createClient(url, key, { accessToken: async () => ticket.token })
  try {
    await client.realtime.setAuth(ticket.token)
    const channel = client.channel(ticket.topic, { config: { private: true } })
    return await new Promise<boolean>((resolve) => {
      const timeout = setTimeout(() => resolve(false), 3000)
      channel
        .on('presence', { event: 'sync' }, () => {
          const roster = channel.presenceState()
          clearTimeout(timeout)
          resolve(Boolean(roster[observer]?.length) && !roster[peerId]?.length)
        })
        .subscribe((status) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            clearTimeout(timeout)
            resolve(false)
          }
        })
    })
  } catch {
    return false
  } finally {
    await client.removeAllChannels()
  }
}
