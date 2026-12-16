"use client"

import { useEffect, useId, useRef, useState } from 'react'
import useSWR from 'swr'
import { Feather, LoaderCircle } from 'lucide-react'
import { proseInput, proseRangeLabel, proseRanges, type ProseDraft, type ProseEvent, type ProseInput, type ProseReason } from '@/lib/storybook-prose-format'
import { studioRequest } from './story-controls'

const pauseMessages: Record<ProseReason, string> = {
  credits: 'No text credits are left today. Try again after midnight India time.',
  'provider-limit': 'The AI service reached a limit. Come back later to pick up where you left off.',
  paused: 'The AI stopped before the story was finished. Continue from the saved text when you’re ready.',
  short: 'The story is shorter than your chosen range. Continue writing to finish it.',
  empty: 'The AI didn’t return any story text. No text credit was used.',
  safety: 'The AI stopped for a school safety check. Review your idea or continue by hand.',
  unavailable: 'The AI service is unavailable right now. Try again later or keep writing by hand.',
}

function useProseReveal(text: string, writing: boolean) {
  const [displayed, setDisplayed] = useState(text)
  const revealed = useRef(text)

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const show = (value: string) => { revealed.current = value; setDisplayed(value) }
    if (!writing || motion.matches || !text.startsWith(revealed.current)) { show(text); return }
    let frame = 0
    let last = 0
    function tick(time: number) {
      if (motion.matches) { show(text); return }
      if (time - last >= 32) {
        last = time
        let end = revealed.current.length
        let step = Math.max(2, Math.ceil((text.length - end) / 24))
        for (const character of text.slice(end)) {
          end += character.length
          if (--step === 0) break
        }
        show(text.slice(0, end))
      }
      if (revealed.current.length < text.length) frame = requestAnimationFrame(tick)
    }
    if (revealed.current.length < text.length) frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [text, writing])

  return writing && text.startsWith(displayed) ? displayed : text
}

type Props = {
  endpoint: string
  idea: string
  language?: string
  tone?: string
  legacyActive: boolean
  onAdd: (id: string) => Promise<void>
  onCreditsChange: () => void
  onPages: () => void
}

export function ProseDraftPanel({ endpoint, idea, language = '', tone = '', legacyActive, onAdd, onCreditsChange, onPages }: Props) {
  const headingId = useId()
  const lengthId = useId()
  const [edited, setEdited] = useState<Partial<ProseInput>>({})
  const [live, setLive] = useState<ProseDraft | null>(null)
  const [working, setWorking] = useState(false)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)
  const { data, error: loadError, mutate } = useSWR<{ draft: ProseDraft | null }>(endpoint, studioRequest, {
    refreshInterval: latest => latest?.draft?.state === 'writing' && !working ? 1800 : 0,
    errorRetryCount: 2,
  })
  const draft = live ?? data?.draft
  const input = { idea, language, tone, range: -1, ...draft?.input, ...edited }
  const writing = working || draft?.state === 'writing'
  const visibleText = useProseReveal(draft?.text ?? '', draft?.state === 'writing')
  const canEdit = !!data && !writing && !draft?.text && !legacyActive
  const range = draft ? proseRanges[draft.input.range] : null
  const update = <K extends keyof ProseInput>(field: K, value: ProseInput[K]) => setEdited(current => ({ ...current, [field]: value }))

  async function generate(resume: boolean) {
    if (inFlight.current) return
    const parsed = proseInput.safeParse(input)
    if (!resume && !parsed.success) { setError('Enter a story idea and choose how long it should be.'); return }
    if (resume && !draft) return
    inFlight.current = true
    setWorking(true); setError('')
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(resume ? { action: 'continue', draft: draft?.id } : { action: 'start', input: parsed.data }),
      })
      if (!response.ok || !response.body) {
        const details = await response.json().catch(() => null)
        throw new Error(details?.error || 'The AI couldn’t start. Try again later.')
      }
      const decoder = new TextDecoder()
      const reader = response.body.getReader()
      let buffer = ''
      let terminal = false
      try {
        for (;;) {
          const chunk = await reader.read()
          if (chunk.done) break
          buffer += decoder.decode(chunk.value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() ?? ''
          for (const line of lines) {
            const event = JSON.parse(line) as ProseEvent
            if ('error' in event) throw new Error(event.error)
            setLive(event.draft)
            if (event.draft.state !== 'writing') terminal = true
          }
        }
      } finally { await reader.cancel().catch(() => undefined); reader.releaseLock() }
      if (!terminal) throw new Error('The connection stopped. Your saved story will appear here when it reconnects.')
      setEdited({})
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'The AI stopped. Try again later.') }
    finally {
      const current = await mutate().catch(() => undefined)
      if (current) setLive(null)
      onCreditsChange()
      inFlight.current = false
      setWorking(false)
    }
  }

  async function add() {
    if (!draft || inFlight.current) return
    inFlight.current = true
    setAdding(true); setError('')
    try { await onAdd(draft.id); await mutate(); setLive(null) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not add the story.') }
    finally { inFlight.current = false; setAdding(false) }
  }

  return <section className="story-panel story-prose-draft" aria-labelledby={headingId}>
    <header>
      <p className="story-kicker">AI STORY DRAFT</p>
      <h2 id={headingId} className="font-serif">{draft?.state === 'added' ? 'Your story is in the book' : 'Write a story with AI'}</h2>
      {!draft?.text && <p>Choose a word range, then watch your story take shape. You can turn it into book pages when it&apos;s ready.</p>}
    </header>
    {canEdit && <div className="story-fields">
      <label className="story-field">What is your story about?<textarea placeholder="A young gardener discovers that the plants whisper after sunset…" value={input.idea} maxLength={1500} onChange={event => update('idea', event.target.value)} required /></label>
      <label className="story-field">Story length<select id={lengthId} value={input.range} onChange={event => update('range', Number(event.target.value))} aria-describedby={`${lengthId}-hint`} required>
        <option value={-1} disabled>Choose a word range</option>
        {proseRanges.map((range, index) => <option value={index} key={range[0]}>{proseRangeLabel(range)}</option>)}
      </select><small id={`${lengthId}-hint`}>Up to 2,000 words. You only use a text credit if the AI saves story text.</small></label>
      <details className="story-prose-options"><summary>Language and tone <span>(optional)</span></summary><div className="story-field-grid">
        <label className="story-field">Language<input maxLength={55} value={input.language} placeholder="Same as your idea" onChange={event => update('language', event.target.value)} /></label>
        <label className="story-field">Tone<input maxLength={70} value={input.tone} placeholder="For example, adventurous" onChange={event => update('tone', event.target.value)} /></label>
      </div></details>
    </div>}
    {!data && !draft && <p role="status">{loadError ? 'Could not load your draft.' : 'Checking for a saved story…'} {loadError && <button className="portal-button portal-button-secondary" onClick={() => void mutate()}>Retry</button>}</p>}
    {legacyActive && !draft && <p role="status">An earlier page draft is still writing. Wait for it to stop before starting a new story.</p>}
    {draft?.state !== 'added' && (writing || !!draft?.text) && <div className="story-prose-reading">
      <div className="story-prose-progress">
        <strong role="status">{writing ? 'AI is writing…' : draft?.state === 'ready' ? 'Story ready' : 'Story saved · paused'}</strong>
        {range && <span>{draft?.count ?? 0} words · Target {proseRangeLabel(range)}</span>}
      </div>
      {draft?.text ? <div className="story-prose-transcript font-serif" role="region" aria-label="Generated story text" dir="auto">{visibleText}{draft.state === 'writing' && <span className="story-prose-caret" aria-hidden="true" />}</div> : <p>Waiting for the first words…</p>}
    </div>}
    {!writing && draft?.reason && <p role="status">{pauseMessages[draft.reason]}</p>}
    {error && <p className="story-error" role="alert">{error}</p>}
    <div className="story-actions">
      {canEdit && <button className="portal-button story-primary" type="button" onClick={() => void generate(false)} disabled={!proseInput.safeParse(input).success}><Feather size={17} aria-hidden="true" /> {draft ? 'Try writing again' : 'Write story'}</button>}
      {!writing && draft?.text && draft.state === 'paused' && draft.reason !== 'safety' && <button type="button" className="portal-button story-primary" onClick={() => void generate(true)}>Continue story</button>}
      {draft?.state === 'ready' && <button type="button" className="portal-button story-primary" onClick={() => void add()} disabled={adding}>{adding && <LoaderCircle size={17} aria-hidden="true" className="motion-safe:animate-spin" />}{adding ? 'Checking and adding…' : 'Add story to book'}</button>}
      <button type="button" className="portal-button portal-button-secondary" onClick={onPages}>{draft?.state === 'added' ? 'Open book pages' : 'Write by hand'}</button>
    </div>
  </section>
}
