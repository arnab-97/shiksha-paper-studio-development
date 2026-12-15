import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { artBucket, bookDb, imagePath, noStore, readStoryBody, reply, snapshotArt, StoryError, storyError } from '@/lib/storybook-store'
import { snapshotSchema, uuid } from '@/lib/storybook-schema'

async function educator() {
  const client = await createClient()
  const { data, error } = await client.auth.getUser()
  if (error || !data.user) throw new StoryError('Sign in as an educator to review books.', 401)
  return data.user.id
}
const selection = z.strictObject({ book: uuid, publication: uuid })
async function reportedPublication(roster: string, book: string, publication: string) {
  const db = bookDb()
  const [report, published] = await Promise.all([
    db.from('storybook_reports').select('book_id').eq('roster_id', roster).eq('book_id', book).eq('publication_id', publication).limit(1).maybeSingle(),
    db.from('storybook_books').select('published,hidden,author:students!storybook_books_student_id_fkey!inner(id)').eq('id', book).eq('published_id', publication).eq('published_roster', roster).eq('author.owner_id', roster).maybeSingle(),
  ])
  if (report.error || published.error) throw report.error ?? published.error
  const snapshot = snapshotSchema.safeParse(published.data?.published)
  if (!report.data || !snapshot.success) throw new StoryError('This reported publication is no longer available.', 404)
  return { snapshot: snapshot.data, hidden: published.data?.hidden === true }
}
export async function GET(request: Request) {
  try {
    const roster = await educator()
    const params = new URL(request.url).searchParams
    const db = bookDb()
    if (params.has('book')) {
      const parsed = selection.safeParse({ book: params.get('book'), publication: params.get('publication') })
      if (!parsed.success) throw new StoryError('Choose a reported publication.')
      const { book, publication } = parsed.data
      const { snapshot, hidden } = await reportedPublication(roster, book, publication)
      if (!params.has('asset')) return reply({ snapshot, hidden })
      const asset = uuid.safeParse(params.get('asset'))
      if (!asset.success || !snapshotArt(snapshot, asset.data)) throw new StoryError('This image is not available.', 404)
      const { data, error } = await db.storage.from(artBucket).download(imagePath(book, asset.data))
      if (error || !data) throw new StoryError('This image is not available.', 404)
      return new Response(data, { headers: { ...noStore, 'Content-Type': 'image/jpeg', 'Content-Disposition': 'inline' } })
    }
    const result = await db.from('storybook_reports').select('book_id,publication_id,reason,created_at').eq('roster_id', roster).order('created_at', { ascending: false }).limit(150)
    if (result.error) throw result.error
    if (!result.data.length) return reply({ reports: [] })
    const ids = [...new Set(result.data.map(row => row.book_id))]
    const books = await db.from('storybook_books').select('id,published_id,title:published->>title,hidden,author:students!storybook_books_student_id_fkey!inner(id)').in('id', ids).eq('published_roster', roster).eq('author.owner_id', roster)
    if (books.error) throw books.error
    const byBook = new Map(books.data.map(row => [row.id, row]))
    return reply({ reports: result.data.map(row => {
      const shared = byBook.get(row.book_id)
      const current = shared?.published_id === row.publication_id
      return { ...row, title: current ? shared?.title : null, hidden: current && shared?.hidden, current }
    }) })
  } catch (error) { return storyError(error) }
}
export async function POST(request: Request) {
  try {
    const roster = await educator()
    const parsed = selection.safeParse(await readStoryBody(request, 600))
    if (!parsed.success) throw new StoryError('Choose a reported publication.')
    const { book, publication } = parsed.data
    await reportedPublication(roster, book, publication)
    const { data, error } = await bookDb().from('storybook_books').update({ hidden: true }).eq('id', book).eq('published_roster', roster).eq('published_id', publication).select('id').maybeSingle()
    if (error) throw error
    if (!data) throw new StoryError('This version has already been replaced or unpublished.', 409)
    return reply({ ok: true })
  } catch (error) { return storyError(error) }
}
