import { z } from 'zod'
import { start } from 'workflow/api'
import { HookConflictError } from 'workflow/errors'
import { runStorybookJob } from '@/workflows/storybook'
import { artSchema, blankPage, bookByline, briefSchema, pageSchema, pagesSchema, plainText, reportReasons, snapshotSchema, titleSchema, uuid } from '@/lib/storybook-schema'
import { storyNode } from '@/lib/storybook-editor'
import { artBucket, bookCols, bookDb, creditBalance, getActiveStoryStudent, imagePath, libraryBook, noStore, ownBook, readStoryBody, reply, snapshotArt, StoryError, storyError, studentById } from '@/lib/storybook-store'
import { admitJob, executeShortJob, moderation } from '@/lib/storybook-ai'

export const maxDuration = 60
const version = z.number().int().positive()
const mutations = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('save'), revision: version, title: titleSchema, pages: pagesSchema, cover: artSchema.nullable() }),
  z.strictObject({ action: z.literal('brief'), revision: version, brief: briefSchema }),
  z.strictObject({ action: z.literal('publish'), revision: version }),
  z.strictObject({ action: z.literal('unpublish'), publication: uuid }),
  z.strictObject({ action: z.literal('like'), publication: uuid, liked: z.boolean() }),
  z.strictObject({ action: z.literal('report'), publication: uuid, reason: z.enum(Object.keys(reportReasons) as (keyof typeof reportReasons)[]) }),
  z.strictObject({ action: z.literal('import'), revision: version, job: uuid }),
])
type Context = { params: Promise<{ parts?: string[] }> }
const missing = () => new StoryError('This book is not available.', 404)
const jobAttempt = (result: unknown) => result && typeof result === 'object' && 'attempt' in result && result.attempt === 1 ? 1 : 0
async function enqueueJob(id: string, book: string, student: string, kind: 'draft' | 'image', attempt = 0) {
  try { await start(runStorybookJob, [id, book, student, kind], { hook: { token: `storybook:${id}:${attempt}`, minRetention: '1 day' } }) }
  catch (error) { if (!HookConflictError.is(error)) throw new StoryError('We couldn’t confirm the job started. Check its progress or retry starting the same job.', 503) }
}

export async function GET(request: Request, context: Context) {
  try {
    const student = await getActiveStoryStudent()
    if (!student) return reply({ error: 'Sign in to open Storybook Studio.' }, 401)
    const [id, section, target, extra] = (await context.params).parts ?? []
    if (!uuid.safeParse(id).success || extra) throw missing()
    const db = bookDb()
    const { searchParams } = new URL(request.url)
    if (section === 'art' && uuid.safeParse(target).success) {
      const publication = searchParams.get('publication')
      if (publication) {
        if (!uuid.safeParse(publication).success) throw missing()
        const shared = await libraryBook(id, student.owner_id, publication)
        if (!shared || !snapshotArt(shared.published, target)) throw missing()
      } else {
        if (!(await ownBook(id, student.id))) throw missing()
        const { data, error } = await db.from('storybook_requests').select('id').eq('id', target).eq('book_id', id).eq('student_id', student.id).eq('kind', 'image').eq('state', 'done').maybeSingle()
        if (error) throw error
        if (!data) throw missing()
      }
      const { data, error } = await db.storage.from(artBucket).download(imagePath(id, target, searchParams.get('thumb') === '1'))
      if (error || !data) throw missing()
      return new Response(data, { headers: { ...noStore, 'Content-Type': 'image/jpeg', 'Content-Disposition': 'inline' } })
    }
    const book = await ownBook(id, student.id)
    if (!book) throw missing()
    if (section === 'jobs' && !target) {
      const [jobs, credits] = await Promise.all([
        db.from('storybook_requests').select('id,kind,state,result,created_at,updated_at').eq('book_id', id).eq('student_id', student.id).order('created_at', { ascending: false }).limit(40),
        creditBalance(student.id),
      ])
      if (jobs.error) throw jobs.error
      const rows = (jobs.data ?? []).map(job => ({ ...job, canStart: job.state === 'queued' && Date.now() - Date.parse(job.updated_at) > 8000, state: job.state === 'processing' && Date.now() - Date.parse(job.updated_at) > 240_000 ? 'uncertain' : job.state }))
      return reply({ jobs: rows, credits, book })
    }
    if (section) throw missing()
    return reply({ book })
  } catch (error) { return storyError(error) }
}

export async function POST(request: Request, context: Context) {
  try {
    const student = await getActiveStoryStudent()
    if (!student) return reply({ error: 'Sign in to open Storybook Studio.' }, 401)
    const parts = (await context.params).parts ?? []
    const [id, section] = parts
    const db = bookDb()
    if (parts.length === 0) {
      const body = z.strictObject({ mode: z.enum(['manual', 'guided']) }).safeParse(await readStoryBody(request, 500))
      if (!body.success) throw new StoryError('Choose how to start your book.')
      const { data, error } = await db.from('storybook_books').insert({ student_id: student.id, title: 'Untitled story', mode: body.data.mode, pages: body.data.mode === 'manual' ? [blankPage(crypto.randomUUID())] : [] }).select('id').single()
      if (error) throw error
      return reply({ id: data.id }, 201)
    }
    if (!uuid.safeParse(id).success || parts.length > 2) throw missing()
    if (section === 'resume') {
      const input = z.strictObject({ job: uuid }).safeParse(await readStoryBody(request, 350))
      if (!input.success) throw new StoryError('Choose a job to resume.')
      const book = await ownBook(id, student.id)
      if (!book) throw missing()
      const { data, error } = await db.from('storybook_requests').select('id,kind,state,updated_at,result,payload').eq('id', input.data.job).eq('book_id', id).eq('student_id', student.id).maybeSingle()
      if (error) throw error
      if (!data || (data.kind !== 'draft' && data.kind !== 'image')) throw missing()
      let attempt = Number(data.result?.attempt ?? 0)
      if (data.state !== 'queued') {
        if (data.kind !== 'draft' || data.state !== 'done' || !data.result?.ready || data.result.ready >= data.result.total || attempt >= 1 || book.approved_brief_id !== data.payload.briefId) throw new StoryError('This job does not have confirmed missing work to retry.', 409)
        attempt++
        const update = await db.from('storybook_requests').update({ state: 'queued', updated_at: new Date().toISOString(), result: { ...data.result, attempt } }).eq('id', data.id).eq('book_id', id).eq('student_id', student.id).eq('updated_at', data.updated_at).eq('state', 'done').select('id').maybeSingle()
        if (update.error) throw update.error
        if (!update.data) throw new StoryError('This job is already being resumed.', 409)
      }
      await enqueueJob(data.id, id, student.id, data.kind, attempt)
      return reply({ id: data.id }, 202)
    }
    if (section === 'jobs') {
      const book = await ownBook(id, student.id)
      if (!book) throw missing()
      const job = await admitJob(student, book, await readStoryBody(request, 35_000))
      if (job.kind === 'draft' || job.kind === 'image') {
        if (job.state === 'queued') await enqueueJob(job.id, id, student.id, job.kind, jobAttempt(job.result))
        return reply({ id: job.id }, 202)
      }
      const result = await executeShortJob(job.id, id, student.id)
      return reply({ id: job.id, state: result.state, result: result.result })
    }
    if (section) throw missing()
    const parsed = mutations.safeParse(await readStoryBody(request))
    if (!parsed.success) throw new StoryError('Check the page length, formatting, or fields and try again.')
    const input = parsed.data
    if (input.action === 'like' || input.action === 'report') {
      if (!(await libraryBook(id, student.owner_id, input.publication))) throw missing()
      const result = input.action === 'report'
        ? await db.from('storybook_reports').upsert({ book_id: id, publication_id: input.publication, student_id: student.id, roster_id: student.owner_id, reason: input.reason }, { onConflict: 'book_id,publication_id,student_id', ignoreDuplicates: true })
        : input.liked
          ? await db.from('storybook_likes').upsert({ book_id: id, student_id: student.id }, { onConflict: 'book_id,student_id', ignoreDuplicates: true })
          : await db.from('storybook_likes').delete().eq('book_id', id).eq('student_id', student.id)
      if (result.error) throw result.error
      return reply({ ok: true })
    }
    const book = await ownBook(id, student.id)
    if (!book) throw missing()
    if (input.action === 'unpublish') {
      const { error } = await db.from('storybook_books').update({ published: null, published_id: null, published_at: null, published_roster: null }).eq('id', id).eq('student_id', student.id).eq('published_id', input.publication)
      if (error) throw error
      return reply({ ok: true })
    }
    if (input.revision !== book.revision) throw new StoryError('A newer version is saved. Copy any unsaved writing before reloading the newest version.', 409)
    let update: Record<string, unknown>
    if (input.action === 'publish') {
      if (book.hidden) throw new StoryError('An educator has hidden this book. Ask your educator before sharing it again.', 403)
      if (!book.pages.some(page => plainText(page.doc).trim() || page.art)) throw new StoryError('Add some writing or an illustration before publishing.')
      const snapshot = snapshotSchema.parse({ title: book.title, byline: bookByline(student.full_name), pages: book.pages, cover: book.cover })
      await moderation(student.owner_id, book.id, snapshot)
      const current = await studentById(student.id)
      if (!current || current.owner_id !== student.owner_id) throw missing()
      const { data, error } = await db.from('storybook_books').update({ published: snapshot, published_id: crypto.randomUUID(), published_at: new Date().toISOString(), published_roster: student.owner_id, revision: book.revision + 1 }).eq('id', id).eq('student_id', student.id).eq('revision', book.revision).eq('hidden', false).select(bookCols).maybeSingle()
      if (error) throw error
      if (!data) throw new StoryError('Your saved version changed. Preview it again before publishing.', 409)
      return reply({ book: data })
    }
    if (input.action === 'brief') {
      if (book.mode !== 'guided') throw missing()
      update = { storyboard: input.brief, brief_id: crypto.randomUUID(), approved_brief_id: null }
    } else if (input.action === 'import') {
      const job = await db.from('storybook_requests').select('id').eq('book_id', id).eq('student_id', student.id).eq('id', input.job).eq('kind', 'draft').maybeSingle()
      if (job.error) throw job.error
      if (!job.data) throw missing()
      const chunks = await db.from('storybook_chunks').select('result').eq('request_id', input.job).eq('state', 'done').order('chunk')
      if (chunks.error) throw chunks.error
      const existing = new Set(book.pages.map(page => page.id))
      const extras = (chunks.data ?? []).flatMap(chunk => z.array(pageSchema).max(3).parse(chunk.result)).filter(page => !existing.has(page.id))
      if (!extras.length) return reply({ book })
      const pages = [...book.pages, ...extras]
      if (!pagesSchema.safeParse(pages).success) throw new StoryError('There isn’t enough room to add those draft pages.')
      update = { pages }
    } else {
      try { input.pages.forEach(page => storyNode(page.doc)) } catch { throw new StoryError('Use headings, basic emphasis, quotes, or simple lists.') }
      const artIds = [...new Set([input.cover?.id, ...input.pages.map(page => page.art?.id)].filter((asset): asset is string => !!asset))]
      if (artIds.length) {
        const { data, error } = await db.from('storybook_requests').select('id').eq('book_id', id).eq('student_id', student.id).eq('kind', 'image').eq('state', 'done').in('id', artIds)
        if (error) throw error
        if (data.length !== artIds.length) throw new StoryError('An illustration is unavailable or still being made.')
      }
      if (input.pages.reduce((total, page) => total + plainText(page.doc).length, 0) > 32_000) throw new StoryError('Keep the full book under 32,000 characters.')
      update = { title: input.title, pages: input.pages, cover: input.cover }
    }
    const { data, error } = await db.from('storybook_books').update({ ...update, revision: book.revision + 1, updated_at: new Date().toISOString() }).eq('id', id).eq('student_id', student.id).eq('revision', book.revision).select(bookCols).maybeSingle()
    if (error) throw error
    if (!data) throw new StoryError('A newer version was saved. Reopen the book to review it.', 409)
    return reply({ book: data })
  } catch (error) { return storyError(error) }
}
