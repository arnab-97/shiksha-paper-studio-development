'use client'

import { ImageUp, PencilLine, WandSparkles } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { drawingToSketch } from './drawing-to-sketch'

const ideas = ['Fox astronaut', 'Robot with glasses', 'Bunny with a scarf', 'Bear with a magic wand']

export function CharacterCreator({ remaining }: { remaining: number | null }) {
  const router = useRouter()
  const [mode, setMode] = useState<'description' | 'drawing'>('description')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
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
        : { mode, id, title: cleanTitle, description: idea }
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
              <textarea id="character-description" name="description" value={description} placeholder="A fox astronaut with glasses…" onChange={event => { setDescription(event.target.value); changeInput() }} maxLength={240} minLength={3} rows={3} aria-describedby="character-description-help" required />
            </label>
            <p id="character-description-help" className="character-help">The sketch tool uses built-in shapes. Try an animal or robot with a few details, such as glasses or a scarf.</p>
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
        <button className="portal-button" type="submit" disabled={disabled}><WandSparkles size={17} aria-hidden="true" /> {busy ? 'Making your sketch…' : 'Make sketch'}</button>
      </fieldset>
      {!remaining && <p className="character-help">{remaining === null ? 'Your sketch allowance could not load. Try refreshing.' : 'You’ve used this month’s sketches. You can still colour everything in your gallery.'}</p>}
      {error && <p className="character-error" role="alert">{error}</p>}
      <p className="character-help" role="status">{status}</p>
    </form>
  )
}
