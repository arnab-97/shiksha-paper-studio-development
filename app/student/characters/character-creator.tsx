'use client'

import { ImageUp, PencilLine, WandSparkles } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { drawingToSketch } from './drawing-to-sketch'

const ideas = ['Fox astronaut', 'Robot with glasses', 'Bunny with a scarf', 'Bear with a magic wand']
const styles = [
  { value: 'storybook', label: 'Storybook ink' },
  { value: 'cartoon', label: 'Bold cartoon' },
  { value: 'fantasy', label: 'Dreamy fantasy' },
] as const

type IllustrationStyle = (typeof styles)[number]['value']

export function CharacterCreator({ remaining }: { remaining: number | null }) {
  const router = useRouter()
  const [mode, setMode] = useState<'description' | 'drawing'>('description')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [style, setStyle] = useState<IllustrationStyle>('storybook')
  const [drawing, setDrawing] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const requestId = useRef<string | null>(null)
  const locked = useRef(false)

  function changeInput() {
    requestId.current = null
    setError('')
    setStatus('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked.current || !remaining) return
    const cleanTitle = title.trim()
    const idea = description.trim()
    if (!cleanTitle || (mode === 'description' ? idea.length < 3 : !drawing)) {
      setError('Give your character a name and add an idea or drawing.')
      return
    }
    locked.current = true
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const id = requestId.current ??= crypto.randomUUID()
      const input = mode === 'drawing' && drawing
        ? { mode, id, title: cleanTitle, png: await drawingToSketch(drawing) }
        : { mode, id, title: cleanTitle, description: idea, style }
      const result = await fetch('/api/student/characters', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
      })
      const data = await result.json()
      if (!result.ok) {
        if (result.status === 429) router.refresh()
        throw new Error(data.error ?? 'Your sketch could not be saved.')
      }
      setTitle('')
      setDescription('')
      setDrawing(null)
      setMode('description')
      setStyle('storybook')
      requestId.current = null
      setStatus('Sketch saved. It’s ready on the colouring bench.')
      router.push(`/student/characters?character=${encodeURIComponent(data.id)}#colour-bench`)
      router.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your sketch could not be saved.')
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  const disabled = busy || !remaining
  return (
    <form className="character-form" onSubmit={submit}>
      <fieldset className="character-form" disabled={disabled}>
        <legend className="sr-only">Sketch source</legend>
        <div className="character-modes">
          <button type="button" aria-pressed={mode === 'description'} onClick={() => { setMode('description'); changeInput() }}><PencilLine size={16} aria-hidden="true" /> Describe it</button>
          <button type="button" aria-pressed={mode === 'drawing'} onClick={() => { setMode('drawing'); changeInput() }}><ImageUp size={16} aria-hidden="true" /> Use a drawing</button>
        </div>
        <label className="character-field" htmlFor="character-name">Character name
          <input id="character-name" name="title" value={title} placeholder="e.g. Luna" onChange={event => { setTitle(event.target.value); changeInput() }} maxLength={60} required />
        </label>
        {mode === 'description' ? (
          <>
            <label className="character-field" htmlFor="character-description">Describe your character
              <textarea id="character-description" name="description" value={description} placeholder="A fox astronaut with round glasses, a patch-covered suit, and a curious smile…" onChange={event => { setDescription(event.target.value); changeInput() }} maxLength={240} minLength={3} rows={3} aria-describedby="character-description-help" required />
            </label>
            <p id="character-description-help" className="character-help">The AI turns your idea into original coloring-book line art. Describe its look, pose, expression, outfit, powers, patterns, or tiny details.</p>
            <label className="character-field" htmlFor="character-illustration-style">Illustration style
              <select id="character-illustration-style" value={style} onChange={event => { setStyle(event.target.value as IllustrationStyle); changeInput() }} aria-describedby="character-style-help">
                {styles.map(option => <option value={option.value} key={option.value}>{option.label}</option>)}
              </select>
            </label>
            <p id="character-style-help" className="character-help">Pick a look, then make another version with a different pose or details to explore new designs.</p>
            <div className="character-ideas" aria-label="Example ideas">
              {ideas.map(idea => <button type="button" key={idea} onClick={() => { setDescription(idea); changeInput() }}>{idea}</button>)}
            </div>
          </>
        ) : (
          <label className="character-field" htmlFor="character-drawing">Choose a drawing
            <input id="character-drawing" type="file" accept="image/png,image/jpeg" aria-describedby="character-drawing-help" onChange={event => { setDrawing(event.target.files?.[0] ?? null); changeInput() }} />
            {drawing && <span className="character-help">Selected: {drawing.name}</span>}
            <span id="character-drawing-help" className="character-help">Use a high-contrast PNG or JPEG of a drawing (up to 8 MB). Only the converted outline is saved; avoid photos of people.</span>
          </label>
        )}
        <button className="portal-button" type="submit" disabled={disabled}><WandSparkles size={17} aria-hidden="true" /> {busy ? 'Drawing your character…' : 'Make character sketch'}</button>
      </fieldset>
      {!remaining && <p className="character-help">{remaining === null ? 'Your sketch allowance could not load. Try refreshing.' : 'You’ve used this month’s sketches. You can still colour everything in your gallery.'}</p>}
      {error && <p className="character-error" role="alert">{error}</p>}
      <p className="character-help" role="status">{status}</p>
    </form>
  )
}
