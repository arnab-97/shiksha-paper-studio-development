import 'server-only'
import { cache } from 'react'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStudentSession } from '@/lib/student-session'
import { currentStudentDay } from '@/lib/student-characters'
import { IMAGE_LIMIT, TEXT_LIMIT, type StoryBook, snapshotSchema, type StorySnapshot } from './storybook-schema'

export const noStore = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
export const bookCols = 'id,title,mode,pages,cover,revision,storyboard,brief_id,approved_brief_id,published_id,hidden'
export const bookDb = createAdminClient
export const artBucket = 'storybook-private'
export const imagePath = (book: string, asset: string, thumb = false) => `${book}/${asset}${thumb ? '-thumb' : ''}.jpg`
export const getActiveStoryStudent = cache(async () => {
  const session = await getStudentSession()
  if (!session) return null
  return studentById(session.studentId)
})
export async function studentById(id: string) {
  const { data, error } = await bookDb().from('students').select('id,full_name,owner_id,is_active').eq('id', id).maybeSingle()
  if (error) throw error
  return data?.is_active ? data as { id: string; full_name: string; owner_id: string } : null
}
export type StoryStudent = NonNullable<Awaited<ReturnType<typeof studentById>>>
export async function ownBook(bookId: string, studentId: string) {
  const { data, error } = await bookDb().from('storybook_books').select(bookCols).eq('id', bookId).eq('student_id', studentId).maybeSingle()
  if (error) throw error
  return data as StoryBook | null
}
export async function creditBalance(id: string) {
  const { data, error } = await bookDb().from('storybook_requests').select('kind').eq('student_id', id).eq('credit_day', currentStudentDay()).neq('state', 'failed')
  if (error) throw error
  const images = data.filter(row => row.kind === 'image').length
  return { text: Math.max(0, TEXT_LIMIT - (data.length - images)), images: Math.max(0, IMAGE_LIMIT - images) }
}
export function reply(body: unknown, status = 200) { return Response.json(body, { status, headers: noStore }) }
export class StoryError extends Error { constructor(message: string, readonly status = 400) { super(message) } }
export function storyError(error: unknown) {
  return error instanceof StoryError ? reply({ error: error.message }, error.status) : reply({ error: 'Storybook Studio could not finish that action. Try again.' }, 500)
}
export async function readStoryBody(request: Request, size = 700_000) {
  const site = request.headers.get('sec-fetch-site')
  if ((site && site !== 'same-origin' && site !== 'none') || request.headers.get('content-type')?.split(';')[0] !== 'application/json') throw new StoryError('This request is not allowed.', 403)
  if (!request.body || Number(request.headers.get('content-length') ?? 0) > size) throw new StoryError('This request is too large.', 413)
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let bytes = 0
  let text = ''
  try {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      bytes += chunk.value.length
      if (bytes > size) { await reader.cancel(); throw new StoryError('This request is too large.', 413) }
      text += decoder.decode(chunk.value, { stream: true })
    }
    return JSON.parse(text + decoder.decode()) as unknown
  } catch (error) {
    if (error instanceof StoryError) throw error
    throw new StoryError('The request could not be read.')
  } finally { reader.releaseLock() }
}
export async function libraryBook(book: string, roster: string, publication?: string) {
  let query = bookDb().from('storybook_books').select('id,published,published_id,student_id').eq('id', book).eq('published_roster', roster).eq('hidden', false).not('published_id', 'is', null)
  if (publication) query = query.eq('published_id', publication)
  const { data, error } = await query.maybeSingle()
  if (error) throw error
  if (!data) return null
  const owner = await studentById(data.student_id)
  const snapshot = snapshotSchema.safeParse(data.published)
  return owner?.owner_id === roster && snapshot.success ? { ...data, published: snapshot.data } : null
}
export function snapshotArt(snapshot: StorySnapshot, assetId: string) {
  return snapshot.cover?.id === assetId || snapshot.pages.some(page => page.art?.id === assetId)
}
