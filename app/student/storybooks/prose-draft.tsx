"use client"

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import useSWR, { useSWRConfig } from 'swr'
import { track } from '@vercel/analytics'
import { LoaderCircle } from 'lucide-react'
import { proseInput, proseRangeLabel, proseRanges, type ProseDraft, type ProseEvent, type ProseInput, type ProseReason } from '@/lib/storybook-prose-format'
import { api, StoryComposer, StoryDialog, studioRequest, StudioRequestError } from './story-controls'
import { ProseTranscript } from './prose-transcript'

const defaultInput: ProseInput = { idea: '', language: '', tone: '', range: 0, lengthExplicit: false }
const pauseMessages: Record<ProseReason, string> = {
  credits: 'No text credits are left today. Try again after midnight India time or write it yourself.',
  'provider-limit': 'The AI service reached a limit. Try again later or write it yourself.',
  paused: 'The AI stopped before it finished. Try again or write it yourself.',
  short: 'The story is shorter than your chosen range. Continue writing to finish it.',
  empty: 'The AI didn’t return any story text. No text credit was used. Try again or write it yourself.',
  safety: 'The school safety filter stopped this story. Keep it age-appropriate, use fictional details, and leave out links or real personal information before trying again.',
  timeout: 'The AI took too long to respond. Your idea is still here. Try again or write it yourself.',
  unavailable: 'The AI service couldn’t finish your story. Try again later or write it yourself.',
  unfinished: 'This draft still needs an ending or has details to resolve. Continue from the saved text.',
}

function DraftFeedback({ draft, error }: { draft?: ProseDraft | null; error: string }) {
  if (error) return <p className="story-error" role="alert">{error}</p>
  if (!draft?.reason || draft.state !== 'paused') return null
  const message = draft.reason === 'paused' && draft.text ? 'The AI stopped before it finished. You can continue from the last saved passage.' : pauseMessages[draft.reason]
  const partial = draft.text && ['safety', 'provider-limit', 'timeout', 'unavailable'].includes(draft.reason)
  if (draft.reason === 'short' || draft.reason === 'unfinished') return <p className="story-status" role="status">{message}</p>
  return <p className="story-error" role="alert">{message}{partial ? ' Your last saved passage is still here.' : !draft.text && draft.reason === 'safety' ? ' No text credit was used.' : ''}</p>
}

type DraftStatus = { draft: ProseDraft | null }
const loadDraft = (endpoint: string) => studioRequest<DraftStatus>(endpoint, undefined, AbortSignal.timeout(8_000))
type Stage = 'preparing' | 'writing' | 'checking'
const proseEndpoint = (bookId: string) => `${api}/prose/${bookId}`
const bookLink = (bookId: string) => `/student/storybooks/${bookId}`

async function readProse(endpoint: string, body: unknown, receive: (event: Exclude<ProseEvent, { error: string }>) => void) {
  const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(120_000) })
  if (!response.ok || !response.body || !response.headers.get('content-type')?.includes('application/x-ndjson')) {
    const details = await response.json().catch(() => null)
    const fallback = [408, 504].includes(response.status) ? pauseMessages.timeout : 'AI couldn’t start. Your idea is still here. Try again.'
    throw new StudioRequestError(typeof details?.error === 'string' ? details.error : fallback, response.status)
  }
  const decoder = new TextDecoder()
  const reader = response.body.getReader()
  let buffer = ''
  try {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      buffer += decoder.decode(chunk.value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        if (!line) continue
        let event: ProseEvent
        try { event = JSON.parse(line) as ProseEvent }
        catch { throw new Error('The AI response was interrupted. Try again or write it yourself.') }
        if ('error' in event) throw new Error(event.error)
        receive(event)
        if ('draft' in event && event.draft.state !== 'writing') return
      }
    }
  } finally { await reader.cancel().catch(() => undefined); reader.releaseLock() }
  throw new Error('The connection stopped before the story finished. Try again or continue from the last saved part.')
}

function DraftReader({ draft, preview, stage, writing, adding, onContinue, onAdd, onPages, onEdit }: {
  draft: ProseDraft | null | undefined; preview: string; stage: Stage | null; writing: boolean; adding: boolean; onContinue: () => void; onAdd: () => void; onPages?: () => void; onEdit?: () => void
}) {
  const ready = draft?.state === 'ready'
  const added = draft?.state === 'added'
  const range = draft ? proseRanges[draft.range ?? draft.input.range] : null
  if (!draft && !writing) return null
  return <div className="story-draft-result">
    {(writing || (!!draft?.text && !added)) && <div className="story-prose-reading">
      <div className="story-prose-progress">
        <strong role="status">{writing ? stage === 'preparing' ? 'Getting your idea ready…' : stage === 'checking' ? 'Checking your story…' : 'Writing your story…' : ready ? 'Saved · Story ready' : 'Saved · Story paused'}</strong>
        {range && !!draft?.count && <span>{draft.count} words · Target {proseRangeLabel(range)}</span>}
      </div>
      <ProseTranscript saved={draft?.text ?? ''} preview={preview} writing={writing} />
      {writing && !draft?.text && !preview && <p>New passages appear as soon as they pass the safety check.</p>}
    </div>}
    {added && <p role="status" className="story-status">Your story is in the book.</p>}
    <div className="story-actions">
      {!writing && !!draft?.text && draft.state === 'paused' && draft.reason !== 'safety' && <button type="button" className="portal-button story-primary" onClick={onContinue} disabled={adding}>Continue story</button>}
      {!writing && ready && <button type="button" className="portal-button story-primary" onClick={onAdd} disabled={adding}>{adding && <LoaderCircle size={17} aria-hidden="true" className="motion-safe:animate-spin" />}{adding ? 'Checking and adding…' : 'Add to book'}</button>}
      {!writing && !!draft?.text && onEdit && <button type="button" className="portal-button portal-button-secondary" onClick={onEdit} disabled={adding}>Edit my idea</button>}
      {!writing && onPages && <button type="button" className="portal-button portal-button-secondary" onClick={onPages}>{added ? 'Open book pages' : 'Write by hand'}</button>}
    </div>
  </div>
}

function useProseFlow(endpoint: string | null, onCreditsChange: () => void) {
  const [stage, setStage] = useState<Stage | null>(null)
  const [starting, setStarting] = useState(false)
  const [preview, setPreview] = useState('')
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const triedPath = useRef<string | null>(null)
  const cache = useSWRConfig()
  const { data, error: loadError, mutate } = useSWR<DraftStatus>(endpoint, loadDraft, {
    refreshInterval: latest => latest?.draft?.state === 'writing' && !stage ? 1800 : 0,
    errorRetryCount: 2,
  })
  const draft = data?.draft

  useEffect(() => {
    if (!stage) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [stage])

  async function generate(getEndpoint: () => Promise<string>, body: { action: 'start'; input: ProseInput } | { action: 'continue'; draft: string }) {
    if (lock.current) return
    lock.current = true
    setStarting(body.action === 'start'); setStage('preparing'); setError('')
    const action = body.action === 'continue' ? 'continue' : endpoint && (draft || triedPath.current === endpoint) ? 'retry' : 'start'
    const started = performance.now()
    let firstSaveMs: number | null = null
    let outcome: string = 'interrupted'
    let path: string | undefined
    let receivedFinalDraft = false
    const observe = (saved: ProseDraft | null, fromStream = false) => {
      if (!saved) return
      if (fromStream && body.action === 'start' && saved.count > 0 && firstSaveMs === null) firstSaveMs = Math.round(performance.now() - started)
      outcome = saved.reason ?? saved.state
    }
    try {
      path = await getEndpoint()
      const activePath = path
      triedPath.current = path
      await readProse(path, body, event => {
        if ('phase' in event) setStage(event.phase)
        else if ('preview' in event) setPreview(event.preview)
        else {
          observe(event.draft, true)
          if (event.draft.state !== 'writing') {
            receivedFinalDraft = true
            if (event.feedback) setError(event.feedback + (event.draft.text ? ' Your last saved passage is still here.' : ' No text credit was used.'))
          }
          void cache.mutate(activePath, { draft: event.draft }, { revalidate: false })
        }
      })
    } catch (failure) {
      if (failure instanceof Error && failure.name === 'TimeoutError') setError(pauseMessages.timeout)
      else if (failure instanceof StudioRequestError) setError(failure.message)
      else setError(failure instanceof TypeError || failure instanceof DOMException ? 'The connection to AI was interrupted. Your idea is still here. Try again or write it yourself.' : failure instanceof Error ? failure.message : 'The AI stopped. Try again later or write it yourself.')
    } finally {
      if (path && !receivedFinalDraft) {
        const activePath = path
        void cache.mutate(activePath, () => loadDraft(activePath), { revalidate: false, throwOnError: false })
      }
      lock.current = false
      setPreview('')
      setStarting(false)
      setStage(null)
      onCreditsChange()
      if (process.env.NODE_ENV === 'production') track('storybook_draft_attempt', { action, outcome, firstSaveMs, savedFirstText: firstSaveMs !== null })
    }
  }

  async function add(onAdd: (id: string) => Promise<void>) {
    if (!draft || lock.current) return
    lock.current = true
    setAdding(true); setError('')
    try { await onAdd(draft.id); await mutate() }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not add the story.') }
    finally { lock.current = false; setAdding(false) }
  }

  const writing = !!stage || !error && draft?.state === 'writing'
  return { draft, data, loadError, mutate, stage, starting, writing, preview, adding, error, setError, generate, add, lock }
}

export function BookStarter({ credits, startingInput = defaultInput }: { credits: number | null; startingInput?: ProseInput }) {
  const router = useRouter()
  const [input, setInput] = useState(startingInput)
  const [book, setBook] = useState<string | null>(null)
  const [manual, setManual] = useState(false)
  const [version, setVersion] = useState(false)
  const guidedId = useRef<string>(null)
  const manualId = useRef<string>(null)
  const endpoint = book ? proseEndpoint(book) : null
  const flow = useProseFlow(endpoint, () => router.refresh())
  const { writing } = flow
  const showComposer = flow.starting || !flow.draft?.text && flow.draft?.state !== 'added'
  const feedback = !flow.stage && <DraftFeedback draft={flow.draft} error={flow.error} />

  async function createGuided() {
    if (book) return proseEndpoint(book)
    guidedId.current ??= crypto.randomUUID()
    const { id } = await studioRequest<{ id: string }>(api, { mode: 'guided', id: guidedId.current }, AbortSignal.timeout(12_000))
    setBook(id)
    return proseEndpoint(id)
  }
  async function openManual() {
    if (flow.lock.current) return
    flow.lock.current = true
    setManual(true); flow.setError('')
    try {
      manualId.current ??= crypto.randomUUID()
      const { id } = await studioRequest<{ id: string }>(api, { mode: 'manual', id: manualId.current })
      router.push(bookLink(id))
    } catch (failure) {
      flow.setError((failure as Error).message); setManual(false); flow.lock.current = false
    }
  }
  function start() {
    const parsed = proseInput.safeParse(input)
    if (parsed.success && !writing && credits !== 0) void flow.generate(createGuided, { action: 'start', input: parsed.data })
  }
  return <div className="story-home-composer">
    {!showComposer && feedback}
    {showComposer && <StoryComposer input={input} onChange={update => setInput(value => ({ ...value, ...update }))} onWrite={start} onManual={openManual} disabled={manual || flow.adding} pending={writing} feedback={feedback} credits={credits} />}
    {manual && <p role="status">Opening your book…</p>}
    <DraftReader draft={flow.draft} preview={flow.preview} stage={flow.stage} writing={writing} adding={flow.adding} onEdit={flow.draft?.state !== 'added' ? () => setVersion(true) : undefined} onContinue={() => { if (endpoint && flow.draft) void flow.generate(async () => endpoint, { action: 'continue', draft: flow.draft.id }) }} onAdd={() => { if (book && endpoint) void flow.add(async id => {
      const { book: latest } = await studioRequest<{ book: { revision: number } }>(`${api}/${book}`)
      await studioRequest(endpoint, { action: 'add', draft: id, revision: latest.revision })
      router.push(`${bookLink(book)}?view=pages`)
    }) }} />
    {book && !writing && <Link className="story-back" href={`${bookLink(book)}${flow.draft?.state === 'added' ? '?view=pages' : ''}`}>{flow.draft?.state === 'added' ? 'Open book' : 'Open saved draft'}</Link>}
    {version && <StoryDialog title="Start a new version?" onClose={() => setVersion(false)}>
      <p>Your existing draft will stay in My Books. The changed idea will start a separate book.</p>
      <div className="story-actions"><button type="button" className="portal-button portal-button-secondary" onClick={() => setVersion(false)}>Keep this draft</button><button type="button" className="portal-button story-primary" onClick={() => { setBook(null); guidedId.current = null; flow.setError(''); setVersion(false) }}>Edit a new version</button></div>
    </StoryDialog>}
  </div>
}

type Props = {
  endpoint: string; idea: string; language?: string; tone?: string; credits: number | null; legacyActive: boolean
  onAdd: (id: string) => Promise<void>; onCreditsChange: () => void; onPages: () => void
}

export function ProseDraftPanel({ endpoint, idea, language = '', tone = '', credits, legacyActive, onAdd, onCreditsChange, onPages }: Props) {
  const heading = useId()
  const [edits, setEdits] = useState<Partial<ProseInput>>({})
  const [version, setVersion] = useState(false)
  const [newVersion, setNewVersion] = useState(false)
  const flow = useProseFlow(endpoint, onCreditsChange)
  const input = { ...defaultInput, idea, language, tone, ...flow.draft?.input, ...edits }
  const { writing } = flow
  const showComposer = flow.starting || !!flow.data && !flow.draft?.text && flow.draft?.state !== 'added' && !legacyActive
  const feedback = !flow.stage && <DraftFeedback draft={flow.draft} error={flow.error} />
  return <section className="story-panel story-prose-draft" aria-labelledby={heading}>
    <header><p className="story-kicker">THE DRAFT</p><h2 id={heading} className="font-serif">{flow.draft?.state === 'added' ? 'Your story is in the book' : 'Your story draft'}</h2></header>
    {!showComposer && feedback}
    {showComposer && <StoryComposer input={input} onChange={update => setEdits(value => ({ ...value, ...update }))} onWrite={() => { const parsed = proseInput.safeParse(input); if (parsed.success && !writing && credits !== 0) void flow.generate(async () => endpoint, { action: 'start', input: parsed.data }) }} onManual={onPages} pending={writing} feedback={feedback} credits={credits} />}
    {!flow.data && !flow.draft && !writing && <p role="status">{flow.loadError ? 'Could not load your draft.' : 'Checking for a saved story…'} {flow.loadError && <button className="portal-button portal-button-secondary" onClick={() => void flow.mutate()}>Retry</button>}</p>}
    {legacyActive && !flow.draft && <p role="status">An earlier page draft is still writing. Wait for it to stop before starting a new story.</p>}
    <DraftReader draft={flow.draft} preview={flow.preview} stage={flow.stage} writing={writing} adding={flow.adding} onContinue={() => { if (flow.draft) void flow.generate(async () => endpoint, { action: 'continue', draft: flow.draft.id }) }} onAdd={() => void flow.add(async id => { await onAdd(id); onPages() })} onPages={!showComposer ? onPages : undefined} onEdit={flow.draft?.state !== 'added' ? () => setVersion(true) : undefined} />
    {version && <StoryDialog title={newVersion ? 'Edit your idea' : 'Start a new version?'} onClose={() => { setVersion(false); setNewVersion(false) }}>
      {newVersion ? <BookStarter credits={credits} startingInput={input} /> : <><p>The changed idea will start a separate book. This draft and any existing pages will stay as they are.</p><div className="story-actions"><button type="button" className="portal-button portal-button-secondary" onClick={() => setVersion(false)}>Keep this draft</button><button type="button" className="portal-button story-primary" onClick={() => setNewVersion(true)}>Edit a new version</button></div></>}
    </StoryDialog>}
  </section>
}
