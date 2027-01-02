import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { createHmac } from 'node:crypto'

// The deployed listener role only reads revision broadcasts. Never put students
// from different classes on a shared, predictable public topic.
export function playgroundChannel(topic: unknown) {
  const secret = process.env.SUPABASE_JWT_SECRET
  if (!secret || typeof topic !== 'string' || !/^playground:[a-f0-9-]{36}$/.test(topic)) return null
  const room = createHmac('sha256', secret).update('courtyard-live:' + topic).digest('base64url')
  return { topic: `playground:courtyard:main:${room}` }
}

export async function confirmedDeparture(
  ticket: NonNullable<ReturnType<typeof playgroundChannel>>,
  observer: string,
  peerId: string
) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key || observer === peerId) return false
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  try {
    const channel = client.channel(ticket.topic)
    return await new Promise<boolean>((resolve) => {
      const timeout = setTimeout(() => resolve(false), 3000)
      channel.on('presence', { event: 'sync' }, () => {
        const roster = channel.presenceState()
        clearTimeout(timeout)
        resolve(Boolean(roster[observer]?.length) && !roster[peerId]?.length)
      }).subscribe((status, err) => {
        if (status !== 'SUBSCRIBED') {
          console.error('[playground/observer]', status, err, err?.message)
          clearTimeout(timeout)
          resolve(false)
        }
      })
    })
  } catch (error) {
    console.error('[playground/observer]', error)
    return false
  } finally {
    await client.removeAllChannels()
  }
}
