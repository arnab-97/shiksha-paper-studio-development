import { z } from 'zod'
import { addProse, beginProse, logProseFailure, proseStatus } from '@/lib/storybook-prose'
import { proseInput } from '@/lib/storybook-prose-format'
import { uuid } from '@/lib/storybook-schema'
import { getActiveStoryStudent, ownBook, readStoryBody, reply, StoryError, storyError } from '@/lib/storybook-store'

export const maxDuration = 120
const bodyShape = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('start'), input: proseInput }),
  z.strictObject({ action: z.literal('continue'), draft: uuid }),
  z.strictObject({ action: z.literal('add'), draft: uuid, revision: z.number().int().positive() }),
])
type Context = { params: Promise<{ id: string }> }

async function contextFor(context: Context) {
  const student = await getActiveStoryStudent()
  if (!student) throw new StoryError('Sign in to open Storybook Studio.', 401)
  const { id } = await context.params
  const book = uuid.safeParse(id).success ? await ownBook(id, student.id) : null
  if (!book || book.mode !== 'guided') throw new StoryError('This book is not available.', 404)
  return { student, book }
}

export async function GET(_request: Request, context: Context) {
  try {
    const { student, book } = await contextFor(context)
    return reply({ draft: await proseStatus(book.id, student.id) })
  } catch (error) {
    if (!(error instanceof StoryError)) logProseFailure('prose API', error)
    return storyError(error)
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const { student, book } = await contextFor(context)
    const parsed = bodyShape.safeParse(await readStoryBody(request, 12_000))
    if (!parsed.success) throw new StoryError('Enter a story idea and use valid story settings.')
    const input = parsed.data
    if (input.action === 'add') return reply({ book: await addProse(book, student, input.draft, input.revision) })
    return await beginProse(book, student, input.action === 'start' ? input.input : null, input.action === 'continue' ? input.draft : null, request.signal)
  } catch (error) {
    if (!(error instanceof StoryError)) logProseFailure('prose API', error)
    return storyError(error)
  }
}
