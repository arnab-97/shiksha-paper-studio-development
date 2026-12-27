"use client"

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Feather, LoaderCircle, ShieldCheck, Sparkles, X } from 'lucide-react'
import { defaultReadingLevel, proseInput, proseRangeLabel, proseRanges, readingLevels, type ProseInput } from '@/lib/storybook-prose-format'

export class StudioRequestError extends Error { constructor(message: string, readonly status: number) { super(message) } }
export async function studioRequest<T>(path: string, input?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, input === undefined ? { cache: 'no-store', signal } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input), signal })
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new StudioRequestError(body?.error || 'This action could not finish. Try again.', response.status)
  return body as T
}
export const api = '/api/student/storybooks'
export const artSrc = (book: string, art: string, publication?: string | null, thumb?: boolean) => `${api}/${book}/art/${art}?${new URLSearchParams({ ...(publication ? { publication } : {}), ...(thumb ? { thumb: '1' } : {}) })}`

export function StoryDialog({ title, children, onClose, wide = false }: { title: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => { dialog?.close() }
  }, [])
  return <dialog ref={ref} className={`story-dialog${wide ? ' story-dialog-wide' : ''}`} aria-labelledby={id} onCancel={event => { event.preventDefault(); onClose() }}>
    <header className="story-dialog-header"><h2 id={id} className="font-serif">{title}</h2><button className="story-icon-button" aria-label="Close" onClick={onClose}><X size={20} /></button></header>
    {children}
  </dialog>
}
const ideaStarters = [
  { label: 'What if…?', ideas: ['What if the school bell could grant one wish?'] },
  { label: 'Mystery', ideas: ['A detective cat investigates a singing moon. Make it funny and keep the moon innocent.'] },
  { label: 'Comic', ideas: ['A comic about two friends who find a tiny dragon in a lunchbox.'] },
  { label: 'Surprise me', ideas: ['A cloud delivers a letter to the wrong mountain.', 'A quiet goalkeeper discovers the football can talk.', 'Write a poem from a library book that wants to be read.'] },
]

export function StoryComposer({ input, onChange, onWrite, onManual, disabled, pending = false, feedback, credits }: {
  input: ProseInput; onChange: (input: Partial<ProseInput>) => void; onWrite: () => void; onManual?: () => void; disabled?: boolean; pending?: boolean; feedback?: ReactNode; credits: number | null
}) {
  const hint = useId()
  const ideaRef = useRef<HTMLTextAreaElement>(null)
  const [starter, setStarter] = useState('')
  const blocked = disabled || pending
  return <form className="story-composer story-fields" onSubmit={event => { event.preventDefault(); if (!blocked) onWrite() }}>
    <label className="story-field story-composer-prompt"><span className="font-serif">What story do you want to tell?</span>
      <textarea ref={ideaRef} dir="auto" rows={3} maxLength={1500} required disabled={disabled} readOnly={pending} aria-describedby={hint} value={input.idea} onChange={event => onChange({ idea: event.target.value })} placeholder="A word, a character, or a whole adventure…" />
    </label>
    <p id={hint} className="story-muted studio-safety-note"><ShieldCheck size={17} aria-hidden="true" /> <span>AI checks stories for student safety. Keep your idea age-appropriate and leave out graphic violence, harm to children, and real personal details.</span></p>
    <div className="story-actions story-starters" role="group" aria-label="Idea starters">
      {ideaStarters.map(({ label, ideas }) => <button className="portal-button portal-button-secondary" type="button" key={label} disabled={blocked} onClick={() => {
        const choices = ideas.filter(idea => idea !== input.idea && ` ${idea}` !== starter)
        const idea = (choices.length ? choices : ideas)[Math.floor(Math.random() * (choices.length || ideas.length))]
        const current = input.idea.trimEnd()
        const addition = current ? ` ${idea}` : idea
        if (current.length + addition.length > 1500) return
        onChange({ idea: current + addition }); setStarter(addition); ideaRef.current?.focus()
      }}>{label}</button>)}
    </div>
    <details className="story-prose-options">
      <summary>Story settings</summary>
      <div className="story-field-grid">
        <label className="story-field">Length<select disabled={blocked} value={input.lengthExplicit === false ? 'auto' : input.range} onChange={event => onChange(event.target.value === 'auto' ? { range: 0, lengthExplicit: false } : { range: Number(event.target.value), lengthExplicit: true })}>
          <option value="auto">From idea (default: short)</option>{proseRanges.map((range, index) => <option value={index} key={range[0]}>{proseRangeLabel(range)}</option>)}
        </select></label>
        <label className="story-field">Reading level<select disabled={blocked} value={input.readingLevel ?? ''} onChange={event => onChange({ readingLevel: readingLevels.find(level => level === event.target.value) })}>
          <option value="">From idea (default: {defaultReadingLevel.toLowerCase()})</option>{readingLevels.map(level => <option key={level}>{level}</option>)}
        </select></label>
        <label className="story-field">Language<input disabled={blocked} maxLength={55} value={input.language} placeholder="Same as your idea" onChange={event => onChange({ language: event.target.value })} /></label>
        <label className="story-field">Tone<input disabled={blocked} maxLength={70} value={input.tone} placeholder="For example, funny and mysterious" onChange={event => onChange({ tone: event.target.value })} /></label>
      </div>
    </details>
    {feedback}
    <div className="story-actions story-composer-actions">
      <button type="submit" className="portal-button story-primary" disabled={blocked || credits === 0 || !proseInput.safeParse(input).success}>
        {pending ? <LoaderCircle size={17} aria-hidden="true" className="motion-safe:animate-spin" /> : <Sparkles size={17} aria-hidden="true" />}
        {pending ? 'Writing your story…' : 'Write my story'}
      </button>
      <span role="status" className="sr-only">{pending ? 'Writing your story…' : ''}</span>
      {onManual && <button type="button" className="portal-button portal-button-secondary" disabled={blocked} onClick={onManual}><Feather size={17} aria-hidden="true" /> Write it myself</button>}
    </div>
    <p className="story-cost studio-story-credit">{credits !== null && <strong><Sparkles size={14} aria-hidden="true" /> {credits} text {credits === 1 ? 'credit' : 'credits'} left</strong>}<span>{credits === 0 ? 'Credits reset at midnight India time.' : 'Saving AI-written text costs 1 credit.'}</span></p>
  </form>
}
