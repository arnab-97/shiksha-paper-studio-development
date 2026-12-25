import { z } from 'zod'
import { start } from 'workflow/api'
import { HookConflictError } from 'workflow/errors'
import { runStorybookJob, runVersionedStorybookDraft } from '@/workflows/storybook'
import { artSchema, blankPage, bookByline, briefSchema, pageSchema, pagesSchema, plainText, reportReasons, snapshotSchema, titleSchema, typographySchema, uuid } from '@/lib/storybook-schema'
import { storyNode } from '@/lib/storybook-editor'
import { artBucket, bookCols, bookDb, creditBalance, getActiveStoryStudent, imagePath, libraryBook, noStore, ownBook, readStoryBody, reply, snapshotArt, StoryError, storyError, studentById } from '@/lib/storybook-store'
import { admitJob, attachVersionedDraft, executeShortJob, moderation, recoverVersionedDraft } from '@/lib/storybook-ai'
import { notifyStorybookPublished } from '@/lib/portal-notifications'
import { awardStudentActivityReward } from '@/lib/rewards'

export const maxDuration = 60
const version = z.number().int().positive()
const mutations = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('save'), revision: version, title: titleSchema, pages: pagesSchema, cover: artSchema.nullable(), typography: typographySchema.optional() }),
  z.strictObject({ action: z.literal('brief'), revision: version, brief: briefSchema }),
  z.strictObject({ action: z.literal('publish'), revision: version }),
  z.strictObject({ action: z.literal('unpublish'), publication: uuid }),
  z.strictObject({ action: z.literal('like'), publication: uuid, liked: z.boolean() }),
  z.strictObject({ action: z.literal('report'), publication: uuid, reason: z.enum(Object.keys(reportReasons) as (keyof typeof reportReasons)[]) }),
  z.strictObject({ action: z.literal('import'), revision: version, job: uuid }),
])
type Context = { params: Promise<{ parts?: string[] }> }
const missing = () => new StoryError('This book is not available.', 404)
const jobAttempt = (result: unknown) => z.object({ attempt: z.number().int().min(0).max(5) }).safeParse(result).data?.attempt ?? 0
async function enqueueJob(id: string, book: string, student: string, kind: 'draft' | 'image', attempt = 0, versioned = false) {
  const options = { hook: { token: `storybook:${id}:${attempt}`, minRetention: '1 day' } } as const
  try {
    if (versioned && kind === 'draft') await start(runVersionedStorybookDraft, [id, book, student, attempt], options)
    else await start(runStorybookJob, [id, book, student, kind], options)
  }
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
      const cols = 'id,kind,state,result,updated_at,draftVersion:payload->>draftVersion'
      const scoped = () => db.from('storybook_requests').select(cols).eq('book_id', id).eq('student_id', student.id).order('created_at', { ascending: false })
      const [jobs, draft] = await Promise.all([
        scoped().neq('kind', 'draft').limit(40),
        book.brief_id ? scoped().eq('kind', 'draft').eq('payload->>briefId', book.brief_id).limit(1).maybeSingle() : null,
      ])
      if (jobs.error || draft?.error) throw jobs.error ?? draft?.error
      const rows = await Promise.all([...(draft?.data ? [draft.data] : []), ...(jobs.data ?? [])].map(async job => {
        const stale = job.state === 'processing' && Date.now() - Date.parse(job.updated_at) > 240_000
        const versioned = job.draftVersion === '2'
        const recovered = versioned ? await recoverVersionedDraft(job.id, id, student.id, book, stale) : null
        return { id: job.id, kind: job.kind, versioned, canStart: job.state === 'queued' && Date.now() - Date.parse(job.updated_at) > 8000, canRetryUnconfirmed: recovered?.canRetryUnconfirmed ?? false, state: recovered?.state ?? (stale ? 'uncertain' : job.state), result: recovered?.result ?? job.result }
      }))
      const [credits, latest] = await Promise.all([creditBalance(student.id), rows.some(row => row.kind === 'draft') ? ownBook(id, student.id) : book])
      return reply({ jobs: rows, credits, book: latest ?? book })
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
      const body = z.strictObject({ mode: z.enum(['manual', 'guided']), id: uuid.optional() }).safeParse(await readStoryBody(request, 500))
      if (!body.success) throw new StoryError('Choose how to start your book.')
      const { mode, id: bookId = crypto.randomUUID() } = body.data
      const { data, error } = await db.from('storybook_books').insert({ id: bookId, student_id: student.id, title: 'Untitled story', mode, pages: mode === 'manual' ? [blankPage(crypto.randomUUID())] : [] }).select('id').single()
      if (error?.code === '23505') {
        const existing = await ownBook(bookId, student.id)
        if (!existing || existing.mode !== mode) throw missing()
        return reply({ id: existing.id })
      }
      if (error) throw error
      return reply({ id: data.id }, 201)
    }
    if (!uuid.safeParse(id).success || parts.length > 2) throw missing()
    if (section === 'resume') {
      const input = z.strictObject({ job: uuid, attempt: z.number().int().min(0).max(5).optional(), retryUnconfirmed: z.literal(true).optional() }).safeParse(await readStoryBody(request, 350))
      if (!input.success) throw new StoryError('Choose a job to resume.')
      const book = await ownBook(id, student.id)
      if (!book) throw missing()
      const { data, error } = await db.from('storybook_requests').select('id,kind,state,updated_at,result,payload').eq('id', input.data.job).eq('book_id', id).eq('student_id', student.id).maybeSingle()
      if (error) throw error
      if (!data || (data.kind !== 'draft' && data.kind !== 'image')) throw missing()
      let attempt = jobAttempt(data.result)
      if (data.kind === 'draft' && data.payload?.draftVersion === 2) {
        if (data.state === 'queued' && !attempt) {
          if (input.data.retryUnconfirmed || (input.data.attempt ?? 0) !== 0 || book.brief_id !== data.payload.briefId) throw new StoryError('The draft has changed. Check its latest progress before retrying.', 409)
        } else {
          const expected = input.data.attempt
          if (expected === undefined) throw new StoryError('Refresh the draft progress before retrying.', 409)
          if (data.state === 'uncertain' && !input.data.retryUnconfirmed) throw new StoryError('Confirm that you want to retry the unconfirmed pages first.', 409)
          if (input.data.retryUnconfirmed && !['uncertain', 'queued'].includes(data.state)) throw new StoryError('The draft has changed. Check its latest progress before retrying.', 409)
          if (data.state !== 'queued' && attempt >= 5) throw new StoryError('This draft has reached its retry limit.', 409)
          const resumed = await db.rpc('storybook_retry_draft', { p_request: data.id, p_book: id, p_student: student.id, p_attempt: expected, p_retry_uncertain: input.data.retryUnconfirmed === true })
          if (resumed.error) throw resumed.error
          if (resumed.data === 'wait') throw new StoryError('The AI provider asked us to wait. Try again when the pause ends.', 429)
          if (resumed.data === 'limit') throw new StoryError('No text credits left today. Your remaining pages have not been requested.', 429)
          if (resumed.data !== 'queued') throw new StoryError('The draft can’t be resumed in its current state. Check its latest progress.', 409)
          const current = await db.from('storybook_requests').select('result,state').eq('id', data.id).eq('book_id', id).eq('student_id', student.id).maybeSingle()
          if (current.error) throw current.error
          if (current.data?.state !== 'queued') return reply({ id: data.id }, 202)
          attempt = jobAttempt(current.data.result)
          if (attempt !== expected && attempt !== expected + 1) throw new StoryError('The draft has changed. Check its latest progress before retrying.', 409)
        }
        await enqueueJob(data.id, id, student.id, 'draft', attempt, true)
        return reply({ id: data.id }, 202)
      }
      if (input.data.retryUnconfirmed) throw new StoryError('Unconfirmed retries are only available for drafts with page checkpoints.', 409)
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
        if (job.state === 'queued') await enqueueJob(job.id, id, student.id, job.kind, jobAttempt(job.result), job.payload.draftVersion === 2)
        return reply({ id: job.id }, 202)
      }
      const result = await executeShortJob(job.id, id, student.id)
      return reply({ id: job.id, state: result.state, result: result.result })
    }
    if (section === 'delete') {
      const book = await ownBook(id, student.id)
      if (!book) throw missing()
      const input = z.union([z.strictObject({}), z.strictObject({ asset: uuid })]).safeParse(await readStoryBody(request, 500))
      if (!input.success) throw new StoryError('Choose the illustration you want to delete.')
      const asset = 'asset' in input.data ? input.data.asset : null
      const { data, error } = await db.rpc('storybook_delete_content', { p_book: id, p_student: student.id, p_asset: asset })
      if (error) throw error
      const result = z.object({ status: z.enum(['deleted', 'missing', 'published']), images: z.array(uuid).optional() }).safeParse(data)
      if (!result.success) throw new Error('Unexpected delete response')
      if (result.data.status === 'published') throw new StoryError('This illustration is in your published book. Unpublish it or replace the picture before deleting.', 409)
      if (result.data.status !== 'deleted') throw missing()
      const images = result.data.images ?? []
      if (images.length) {
        const { error: storageError } = await db.storage.from(artBucket).remove(images.flatMap(assetId => [imagePath(id, assetId), imagePath(id, assetId, true)]))
        if (storageError) console.error('[storybook] Illustration cleanup incomplete', { name: storageError.name })
      }
      if (asset) {
        const latest = await ownBook(id, student.id)
        if (!latest) throw missing()
        return reply({ book: latest, asset })
      }
      return reply({ ok: true })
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
      const parsedSnapshot = snapshotSchema.safeParse({ title: book.title, byline: bookByline(student.full_name), pages: book.pages, cover: book.cover, typography: book.typography })
      if (!parsedSnapshot.success) throw new StoryError('Some pages use formatting or length that can’t be published yet. Open the book, simplify those pages, and try again.', 422)
      const snapshot = parsedSnapshot.data
      await moderation(student.owner_id, book.id, snapshot)
      const current = await studentById(student.id)
      if (!current || current.owner_id !== student.owner_id) throw missing()
      // Re-check the saved revision after the safety check so a stale preview can never be published.
      const latest = await ownBook(id, student.id)
      if (!latest || latest.revision !== book.revision) throw new StoryError('Your book changed while the safety check ran. Review the latest preview and publish again.', 409)
      const { data, error } = await db.from('storybook_books').update({ published: snapshot, published_id: crypto.randomUUID(), published_at: new Date().toISOString(), published_roster: student.owner_id, revision: book.revision + 1 }).eq('id', id).eq('student_id', student.id).eq('revision', book.revision).eq('hidden', false).select(bookCols).maybeSingle()
      if (error) throw error
      if (!data) throw new StoryError('Your saved version changed. Preview it again before publishing.', 409)
      const publicationId = typeof data.published_id === 'string' ? data.published_id : ''
      if (publicationId) await notifyStorybookPublished(db, { ownerId: student.owner_id, bookId: id, publicationId, title: snapshot.title }).catch(() => 0)
      let rewardAwarded = false
      try {
        rewardAwarded = await awardStudentActivityReward(db, { studentId: student.id, ownerId: student.owner_id, eventType: 'storybook-complete', sourceId: id })
      } catch {
        console.error('[storybook] Completion reward could not be recorded.')
      }
      return reply({ book: data, rewardAwarded })
    }
    if (input.action === 'brief') {
      if (book.mode !== 'guided') throw missing()
      update = { storyboard: input.brief, brief_id: crypto.randomUUID(), approved_brief_id: null }
    } else if (input.action === 'import') {
      const job = await db.from('storybook_requests').select('draftVersion:payload->>draftVersion').eq('book_id', id).eq('student_id', student.id).eq('id', input.job).eq('kind', 'draft').maybeSingle()
      if (job.error) throw job.error
      if (!job.data) throw missing()
      if (job.data.draftVersion === '2') {
        if (!(await attachVersionedDraft(input.job, id, student.id, input.revision))) throw new StoryError('The pages changed or there isn’t enough room. Review the current book before adding draft pages.', 409)
        return reply({ book: await ownBook(id, student.id) })
      }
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
      update = { title: input.title, pages: input.pages, cover: input.cover, typography: input.typography ?? book.typography }
    }
    const { data, error } = await db.from('storybook_books').update({ ...update, revision: book.revision + 1, updated_at: new Date().toISOString() }).eq('id', id).eq('student_id', student.id).eq('revision', book.revision).select(bookCols).maybeSingle()
    if (error) throw error
    if (!data) throw new StoryError('A newer version was saved. Reopen the book to review it.', 409)
    return reply({ book: data })
  } catch (error) { return storyError(error) }
}
