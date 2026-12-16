import 'server-only'
import { z } from 'zod'
import { StorybookGeminiError } from './ai/gemini'
import { resolveStudentGeminiKey } from './ai/student-gemini'
import { check, protect } from './storybook-ai'
import { streamStoryProse } from './storybook-prose-ai'
import { boundProse, countProseWords, lastProseBreak, proseInput, proseRanges, proseReasons, storyProsePages, type ProseDraft, type ProseEvent, type ProseInput, type ProseReason } from './storybook-prose-format'
import { MAX_PAGES, pagesSchema, type StoryBook, uuid } from './storybook-schema'
import { bookDb, noStore, ownBook, StoryError, type StoryStudent } from './storybook-store'

const resultShape = z.object({ text: z.string(), run: uuid, complete: z.boolean(), added: z.boolean().optional(), reason: z.enum(proseReasons).nullable() })
const jobShape = z.object({ id: uuid, state: z.enum(['processing', 'done', 'failed']), updated_at: z.string(), payload: z.object({ input: proseInput }), result: resultShape })
type ProseJob = z.infer<typeof jobShape>
const leaseMs = 150_000
const notFound = () => new StoryError('This story draft is not available.', 404)

async function findDraft(book: string, student: string) {
  const { data, error } = await bookDb().from('storybook_requests').select('id,state,result,payload,updated_at').eq('book_id', book).eq('student_id', student).eq('kind', 'draft').eq('payload->>draftVersion', '3').maybeSingle()
  if (error) throw error
  return data ? jobShape.parse(data) : null
}

function asDraft(job: ProseJob): ProseDraft {
  return {
    id: job.id, input: job.payload.input, text: job.result.text, count: countProseWords(job.result.text), reason: job.result.reason,
    state: job.result.added ? 'added' : job.result.complete ? 'ready' : job.state === 'processing' ? 'writing' : 'paused',
  }
}

async function saveProse(job: ProseJob, book: string, student: string, text: string, state: ProseJob['state'], complete = false, reason: ProseReason | null = null) {
  const { data, error } = await bookDb().rpc('storybook_save_prose', { p_request: job.id, p_book: book, p_student: student, p_run: job.result.run, p_text: text, p_state: state, p_complete: complete, p_reason: reason })
  if (error) throw error
  return data === true
}

export async function proseStatus(book: string, student: string) {
  let job = await findDraft(book, student)
  if (job?.state === 'processing' && Date.now() - Date.parse(job.updated_at) >= leaseMs) {
    const text = job.result.text
    await saveProse(job, book, student, text, text ? 'done' : 'failed', false, text ? 'paused' : 'empty')
    job = await findDraft(book, student)
  }
  return job ? asDraft(job) : null
}

function providerReason(error: unknown): ProseReason {
  if (error instanceof StoryError && error.status === 422) return 'safety'
  if (error instanceof StorybookGeminiError) {
    if (['temporary-quota', 'daily-quota', 'model-capacity'].includes(error.kind)) return 'provider-limit'
    if (['configuration', 'unavailable'].includes(error.kind)) return 'unavailable'
    if (error.kind === 'refused') return 'safety'
  }
  return 'paused'
}

export async function beginProse(book: StoryBook, student: StoryStudent, input: ProseInput | null, request: string | null, signal: AbortSignal) {
  if (book.mode !== 'guided') throw notFound()
  if (input) protect([input.idea, input.language, input.tone].join('\n'))
  const key = await resolveStudentGeminiKey(bookDb(), student.owner_id)
  if (!key) throw new StoryError('AI is not configured. No text credit was used. You can keep writing by hand.', 503)
  const run = crypto.randomUUID()
  const { data, error } = await bookDb().rpc('storybook_begin_prose', { p_book: book.id, p_student: student.id, p_run: run, p_request: request, p_input: input })
  if (error) throw error
  if (data === 'limit') throw new StoryError('No text credits left today. You can try again after midnight India time.', 429)
  if (data === 'busy') throw new StoryError('This story is already being written.', 409)
  if (data === 'resume' || data === 'complete') throw new StoryError('This book already has a story draft. Open it to continue or add it to your book.', 409)
  if (data === 'blocked') throw new StoryError('Change the idea before asking AI to try again.', 422)
  if (data !== 'started') throw notFound()
  const job = await findDraft(book.id, student.id)
  if (!job || job.result.run !== run) throw notFound()

  const cancel = new AbortController()
  const streamSignal = AbortSignal.any([signal, cancel.signal, AbortSignal.timeout(105_000)])
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder()
      const emit = (event: ProseEvent) => {
        if (cancel.signal.aborted) return
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
      }
      let committed = job.result.text
      let draft = committed
      let incoming = ''
      let lastSave = 0
      let complete = false
      let reason: ProseReason | null = null
      const [min, max] = proseRanges[job.payload.input.range]
      async function persist(text: string, state: ProseJob['state'], finished = false, why: ProseReason | null = null) {
        if (!(await saveProse(job!, book.id, student.id, text, state, finished, why))) throw new Error('The draft is no longer available.')
        committed = text
        lastSave = Date.now()
        emit({ draft: asDraft({ ...job!, state, result: { ...job!.result, text, complete: finished, reason: why } }) })
      }
      try {
        emit({ draft: asDraft(job) })
        try {
          const finish = await streamStoryProse(key, job.payload.input, committed, streamSignal, async delta => {
            incoming += delta.replace(/\r/gu, '')
            if (!incoming.trim()) return incoming.length >= 32_000
            const base = job.result.text
            const separator = base && !base.endsWith('\n\n') ? (base.endsWith('\n') ? '\n' : '\n\n') : ''
            const next = boundProse(base + separator + incoming.trimStart(), max)
            protect(next.text)
            draft = next.text
            if (next.limited) return true
            if (Date.now() - lastSave > 900) {
              const end = lastProseBreak(draft, committed.length)
              if (end > committed.length && draft.slice(committed.length, end).trim()) await persist(draft.slice(0, end), 'processing')
            }
            return false
          })
          const count = countProseWords(draft)
          if (finish === 'safety') reason = 'safety'
          else if (finish === 'stop' || finish === 'limit' || count === max) {
            complete = count >= min
            reason = complete ? null : count > 0 ? 'short' : 'empty'
            if (finish === 'limit') {
              const boundary = lastProseBreak(draft, committed.length)
              if (boundary > committed.length && countProseWords(draft.slice(0, boundary)) >= min) draft = draft.slice(0, boundary)
            }
          } else reason = 'paused'
        } catch (error) { reason = providerReason(error) }

        if (reason === 'safety') draft = committed
        else if (reason === 'paused') {
          const boundary = lastProseBreak(draft, committed.length)
          if (boundary > committed.length) draft = draft.slice(0, boundary)
        }
        if (!draft.trim()) { draft = ''; if (reason === 'paused') reason = 'empty' }
        await persist(draft, draft ? 'done' : 'failed', complete, reason)
      } catch {
        emit({ error: 'The draft could not save its latest text. Reopen it to continue from the last saved part.' })
      } finally { if (!cancel.signal.aborted) controller.close() }
    },
    cancel() { cancel.abort() },
  })
  return new Response(stream, { headers: { ...noStore, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'X-Accel-Buffering': 'no' } })
}

export async function addProse(book: StoryBook, student: StoryStudent, request: string, revision: number) {
  const job = await findDraft(book.id, student.id)
  if (!job || job.id !== request || !job.result.complete || job.state !== 'done') throw notFound()
  if (job.result.added) return book
  if (book.revision !== revision) throw new StoryError('The book changed. Review its latest pages before adding your story.', 409)
  const pages = storyProsePages(job.result.text, MAX_PAGES - book.pages.length, () => crypto.randomUUID())
  if (!pages.length || !pagesSchema.safeParse([...book.pages, ...pages]).success) throw new StoryError('There isn’t room for the whole story. Make room in your book and try again.', 409)
  try { await check(student.owner_id, { story: job.result.text }) }
  catch (error) {
    if (error instanceof StoryError && error.status === 422) throw error
    throw new StoryError('The school safety check is unavailable. Your draft is saved; try adding it again later.', 503)
  }
  const { data, error } = await bookDb().rpc('storybook_add_prose', { p_request: request, p_book: book.id, p_student: student.id, p_revision: revision, p_pages: pages })
  if (error) throw error
  if (data === 'version' || data === 'room') throw new StoryError('The book changed or there isn’t enough room. Review its latest pages and try again.', 409)
  if (data !== 'added') throw notFound()
  const updated = await ownBook(book.id, student.id)
  if (!updated) throw notFound()
  return updated
}
