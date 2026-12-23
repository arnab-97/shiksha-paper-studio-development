import 'server-only'
import { z } from 'zod'
import { StorybookGeminiError } from './ai/gemini'
import { resolveStudentGeminiKey } from './ai/student-gemini'
import { check, protect } from './storybook-ai'
import { makeProseBrief, ProseIdeaBlocked, reviewProse, streamStoryProse } from './storybook-prose-ai'
import { countProseWords, proseBrief, proseInput, proseReasons, storyProsePages, type ProseBrief, type ProseDraft, type ProseEvent, type ProseInput, type ProseReason } from './storybook-prose-format'
import { writeCheckedProse } from './storybook-prose-generation'
import { MAX_PAGES, pagesSchema, type StoryBook, uuid } from './storybook-schema'
import { bookDb, noStore, ownBook, StoryError, type StoryStudent } from './storybook-store'

const resultShape = z.object({ text: z.string(), run: uuid, complete: z.boolean(), added: z.boolean().optional(), reason: z.enum(proseReasons).nullable() })
const jobShape = z.object({ id: uuid, state: z.enum(['processing', 'done', 'failed']), updated_at: z.string(), payload: z.object({ input: proseInput, brief: proseBrief.optional() }), result: resultShape })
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
    id: job.id, input: job.payload.input, range: job.payload.brief?.range, text: job.result.text, count: countProseWords(job.result.text), reason: job.result.reason,
    state: job.result.added ? 'added' : job.result.complete ? 'ready' : job.state === 'processing' ? 'writing' : 'paused',
  }
}

async function saveProse(job: ProseJob, book: string, student: string, text: string, state: ProseJob['state'], complete = false, reason: ProseReason | null = null) {
  const { data, error } = await bookDb().rpc('storybook_save_prose', { p_request: job.id, p_book: book, p_student: student, p_run: job.result.run, p_text: text, p_state: state, p_complete: complete, p_reason: reason })
  if (error) throw error
  return data === true
}

async function saveBrief(job: ProseJob, book: string, student: string, brief: ProseBrief) {
  const { data, error } = await bookDb().from('storybook_requests').update({ payload: { draftVersion: 3, input: job.payload.input, brief } })
    .eq('id', job.id).eq('book_id', book).eq('student_id', student).eq('kind', 'draft').eq('state', 'processing')
    .eq('payload->>draftVersion', '3').eq('result->>run', job.result.run).select('id').maybeSingle()
  if (error || !data) throw new StoryError('Your draft changed. Reopen it to continue from the saved part.', 409)
  job.payload.brief = brief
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

export function logProseFailure(stage: string, error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : null
  console.error('[storybook-prose] Unexpected failure', {
    stage,
    kind: error instanceof StorybookGeminiError ? error.kind : error instanceof TypeError ? 'TypeError' : 'unexpected',
    code: typeof code === 'string' && /^(?:PGRST\d{3}|[0-9][A-Z0-9]{4})$/.test(code) ? code : undefined,
  })
}

function providerReason(error: unknown): ProseReason {
  if (error instanceof Error && error.name === 'AbortError') return 'paused'
  if (error instanceof StoryError && error.status === 422) return 'safety'
  if (error instanceof Error && error.name === 'TimeoutError') return 'timeout'
  if (error instanceof StorybookGeminiError) {
    if (['temporary-quota', 'daily-quota', 'model-capacity'].includes(error.kind)) return 'provider-limit'
    if (['configuration', 'unavailable'].includes(error.kind)) return 'unavailable'
    if (error.kind === 'refused') return 'safety'
    if (error.kind === 'timeout') return 'timeout'
    logProseFailure('generation or review', error)
    return 'unavailable'
  }
  logProseFailure('generation or review', error)
  return 'unavailable'
}

export async function beginProse(book: StoryBook, student: StoryStudent, input: ProseInput | null, request: string | null, signal: AbortSignal) {
  if (book.mode !== 'guided') throw notFound()
  if (input) {
    try { protect([input.idea, input.language, input.tone, input.readingLevel].join('\n')) }
    catch (error) {
      if (error instanceof StoryError && error.status === 422) throw new StoryError('The school safety check flagged a link, contact detail, or another restricted character. Remove it and try again.', 422)
      throw error
    }
  }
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
  const deadline = Date.now() + 105_000
  const timeLimit = AbortSignal.timeout(105_000)
  const streamSignal = AbortSignal.any([signal, cancel.signal, timeLimit])
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder()
      const emit = (event: ProseEvent) => {
        if (cancel.signal.aborted) return
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
      }
      const active = job!
      let committed = active.result.text
      async function persist(text: string, state: ProseJob['state'], reason: ProseReason | null = null, feedback?: string) {
        const complete = state === 'done' && reason === null
        if (!(await saveProse(active, book.id, student.id, text, state, complete, reason))) throw new Error('The draft is no longer available.')
        committed = text
        emit({ draft: asDraft({ ...active, state, result: { ...active.result, text, complete, reason } }), feedback })
      }
      const settings = active.payload.input
      try {
        emit({ phase: 'preparing' })
        emit({ draft: asDraft(active) })
        const result = await (async () => {
          try {
            const brief = active.payload.brief ?? await makeProseBrief(key, settings, committed, streamSignal)
            if (!active.payload.brief) await saveBrief(active, book.id, student.id, brief)
            return await writeCheckedProse({
              brief, saved: committed, deadline, signal: streamSignal, protect,
              write: (from, repair, append, corrections) => streamStoryProse(key, settings, brief, from, streamSignal, append, repair, corrections),
              review: (text, final) => reviewProse(key, settings, brief, text, final, streamSignal),
              checkpoint: text => persist(text, 'processing'),
              preview: preview => emit({ preview }),
              phase: phase => emit({ phase }),
              classify: providerReason,
            })
          } catch (error) {
            return { text: committed, reason: providerReason(error), feedback: error instanceof ProseIdeaBlocked ? error.message : undefined }
          }
        })()
        await persist(result.text, result.text ? 'done' : 'failed', result.reason && result.reason !== 'safety' && timeLimit.aborted ? 'timeout' : result.reason, 'feedback' in result ? result.feedback : undefined)
      } catch (error) {
        logProseFailure('save or stream', error)
        try { await saveProse(active, book.id, student.id, committed, committed ? 'done' : 'failed', false, 'unavailable') }
        catch (recoveryError) { logProseFailure('save recovery', recoveryError) }
        emit({ error: 'The draft could not save its latest text. Your idea is still here. Try again or continue from the last saved part.' })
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
