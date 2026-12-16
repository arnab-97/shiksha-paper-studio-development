import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { bookDb, readStoryBody, reply, StoryError, storyError } from '@/lib/storybook-store'
import { creditLimitSchema, creditUsageSchema, uuid } from '@/lib/storybook-schema'

const mutation = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('set'), student: uuid, text: creditLimitSchema, image: creditLimitSchema }),
  z.strictObject({ action: z.literal('reset'), student: uuid }),
])
const roster = z.array(z.object({ student_id: uuid, credits: creditUsageSchema }))

async function educatorId() {
  const client = await createClient()
  const { data, error } = await client.auth.getUser()
  if (error || !data.user) throw new StoryError('Sign in as an educator to manage Storybook credits.', 401)
  return data.user.id
}

export async function GET() {
  try {
    const owner = await educatorId()
    const { data, error } = await bookDb().rpc('storybook_roster_credits', { p_owner: owner })
    if (error) throw error
    return reply({ students: roster.parse(data) })
  } catch (error) { return storyError(error) }
}

export async function POST(request: Request) {
  try {
    const owner = await educatorId()
    const parsed = mutation.safeParse(await readStoryBody(request, 600))
    if (!parsed.success) throw new StoryError('Choose a student and use whole-number limits from 0 to 100.')
    const input = parsed.data
    const { data, error } = await bookDb().rpc('storybook_set_credits', {
      p_owner: owner, p_student: input.student,
      p_text: input.action === 'set' ? input.text : null,
      p_image: input.action === 'set' ? input.image : null,
    })
    if (error) throw error
    if (!data) throw new StoryError('Student not found in your roster.', 404)
    return reply({ credits: creditUsageSchema.parse(data) })
  } catch (error) { return storyError(error) }
}
