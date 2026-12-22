import { z } from 'zod'
import { buddyIds, buddyNicknameLimit } from '@/app/student/pip-buddies'
import { getStudentSession } from '@/lib/student-session'
import { createAdminClient } from '@/lib/supabase/admin'

const preferenceSchema = z.strictObject({
  buddy: z.enum(buddyIds),
  nickname: z.string().trim().max(buddyNicknameLimit).regex(/^[^\p{Cc}]*$/u),
})
const resultSchema = z.discriminatedUnion('active', [
  z.object({ active: z.literal(false) }),
  z.object({ active: z.literal(true), preferences: preferenceSchema.nullable() }),
])

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

async function readPreferences(request: Request) {
  const maxBytes = 1024
  if (!request.body || Number(request.headers.get('content-length')) > maxBytes) return null
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) {
        await reader.cancel()
        return null
      }
      chunks.push(value)
    }
    return preferenceSchema.safeParse(JSON.parse(Buffer.concat(chunks).toString('utf8')))
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }
}

async function handle(request?: Request) {
  try {
    const session = await getStudentSession()
    if (!session) return reply({ error: 'Sign in to your student account to continue.' }, 401)
    let preferences: z.infer<typeof preferenceSchema> | undefined
    if (request) {
      const site = request.headers.get('sec-fetch-site')
      if (site && site !== 'same-origin' && site !== 'none') return reply({ error: 'This request is not allowed.' }, 403)
      if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
        return reply({ error: 'Send your buddy choices as JSON.' }, 415)
      }
      const input = await readPreferences(request)
      if (!input?.success) return reply({ error: 'Choose a character and use a nickname of up to 28 characters.' }, 400)
      preferences = input.data
    }
    const { data, error } = await createAdminClient().rpc('student_buddy_preferences_for_session', {
      p_student: session.studentId,
      p_buddy: preferences?.buddy ?? null,
      p_nickname: preferences?.nickname ?? null,
    })
    const result = resultSchema.safeParse(data)
    if (error || !result.success) throw new Error('Buddy preferences unavailable')
    if (!result.data.active) return reply({ error: 'This student account is not active.' }, 403)
    if (preferences && !result.data.preferences) throw new Error('Buddy preferences not saved')
    return reply({ preferences: result.data.preferences })
  } catch {
    return reply({ error: request ? 'Could not save your buddy. Please try again.' : 'Could not load your saved buddy.' }, 503)
  }
}

export function GET() { return handle() }
export function PUT(request: Request) { return handle(request) }
