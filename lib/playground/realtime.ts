import 'server-only'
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
