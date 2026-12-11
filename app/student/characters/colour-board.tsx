'use client'

import { PaintBucket, PencilLine, RotateCcw, Save, Undo2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Character } from '@/lib/student-characters'
import { PAPER_SIZE } from './drawing-to-sketch'
import { fillArea } from './fill-area'

const PALETTE = [
  { label: 'Sunflower', hex: '#f4c34b' }, { label: 'Coral', hex: '#ef7f76' },
  { label: 'Ocean', hex: '#60a3df' }, { label: 'Mint', hex: '#7cbd9c' },
  { label: 'Lilac', hex: '#ab92db' }, { label: 'Snow', hex: '#ffffff' },
]

type Point = { x: number; y: number }

export function ColourBoard({ character, enabled }: { character: Character; enabled: boolean }) {
  const router = useRouter()
  const canvas = useRef<HTMLCanvasElement>(null)
  const history = useRef<ImageData[]>([])
  const pointer = useRef<number | null>(null)
  const lastPoint = useRef<Point | null>(null)
  const [keyboardPoint, setKeyboardPoint] = useState<Point>({ x: PAPER_SIZE / 2, y: PAPER_SIZE / 2 })
  const [showReticle, setShowReticle] = useState(false)
  const [colour, setColour] = useState(PALETTE[0].hex)
  const [tool, setTool] = useState<'fill' | 'brush'>('fill')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [edited, setEdited] = useState(false)
  const [undoCount, setUndoCount] = useState(0)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const busyRef = useRef(false)
  const imageUrl = `/api/student/characters/${character.id}`
  const initialImage = useRef(`${imageUrl}?v=${encodeURIComponent(character.updated_at)}`)

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => { ctx.drawImage(image, 0, 0, PAPER_SIZE, PAPER_SIZE); setReady(true) }
    image.onerror = () => setError('This sketch could not load. Try refreshing the page.')
    image.src = initialImage.current
    return () => { image.onload = null; image.onerror = null }
  }, [])

  function remember(before: ImageData) {
    if (history.current.length === 12) history.current.shift()
    history.current.push(before)
    setUndoCount(history.current.length)
    markEdited()
  }

  function markEdited() {
    setEdited(true)
    setStatus('')
    setError('')
  }

  function paint(ctx: CanvasRenderingContext2D, start: Point, end: Point) {
    ctx.save()
    ctx.globalCompositeOperation = colour === '#ffffff' ? 'source-over' : 'multiply'
    ctx.strokeStyle = colour
    ctx.lineWidth = 16
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(start.x, start.y)
    ctx.lineTo(end.x + (start.x === end.x && start.y === end.y ? .01 : 0), end.y)
    ctx.stroke()
    ctx.restore()
  }

  function start(point: Point) {
    const ctx = canvas.current?.getContext('2d')
    if (!enabled || !ctx || !ready || busyRef.current) return false
    const before = ctx.getImageData(0, 0, PAPER_SIZE, PAPER_SIZE)
    if (tool === 'fill') {
      const filled = fillArea(before, point.x, point.y, colour)
      if (!filled) return false
      ctx.putImageData(filled, 0, 0)
      remember(before)
      return false
    }
    remember(before)
    paint(ctx, point, point)
    return true
  }

  function position(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: Math.max(0, Math.min(PAPER_SIZE - 1, Math.floor((event.clientX - rect.left) / rect.width * PAPER_SIZE))), y: Math.max(0, Math.min(PAPER_SIZE - 1, Math.floor((event.clientY - rect.top) / rect.height * PAPER_SIZE))) }
  }

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (!enabled || !event.isPrimary || event.button !== 0) return
    setShowReticle(false)
    const point = position(event)
    if (start(point)) {
      pointer.current = event.pointerId
      lastPoint.current = point
      event.currentTarget.setPointerCapture(event.pointerId)
    }
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!enabled || pointer.current !== event.pointerId || !lastPoint.current || busyRef.current) return
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    const point = position(event)
    paint(ctx, lastPoint.current, point)
    lastPoint.current = point
  }

  function onPointerEnd(event: PointerEvent<HTMLCanvasElement>) {
    if (pointer.current !== event.pointerId) return
    pointer.current = null
    lastPoint.current = null
  }

  function onKeyDown(event: KeyboardEvent<HTMLCanvasElement>) {
    if (!enabled || !ready || busyRef.current) return
    const offsets: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
    const offset = offsets[event.key]
    if (offset) {
      event.preventDefault()
      setShowReticle(true)
      const step = event.shiftKey ? 2 : 10
      setKeyboardPoint(point => ({ x: Math.max(0, Math.min(PAPER_SIZE - 1, point.x + offset[0] * step)), y: Math.max(0, Math.min(PAPER_SIZE - 1, point.y + offset[1] * step)) }))
    } else if (event.key === ' ' || event.key === 'Enter') {
      if (event.nativeEvent.isComposing || event.keyCode === 229 || event.repeat) return
      event.preventDefault()
      setShowReticle(true)
      start(keyboardPoint)
    }
  }

  function undo() {
    if (!enabled) return
    const ctx = canvas.current?.getContext('2d')
    const previous = history.current.pop()
    if (!ctx || !previous) return
    ctx.putImageData(previous, 0, 0)
    setUndoCount(history.current.length)
    markEdited()
  }

  function restore() {
    const ctx = canvas.current?.getContext('2d')
    if (!enabled || !ctx || busyRef.current) return
    const image = new Image()
    image.crossOrigin = 'anonymous'
    busyRef.current = true
    setBusy(true)
    const unlock = () => { busyRef.current = false; setBusy(false) }
    image.onload = () => {
      const before = ctx.getImageData(0, 0, PAPER_SIZE, PAPER_SIZE)
      ctx.drawImage(image, 0, 0, PAPER_SIZE, PAPER_SIZE)
      remember(before)
      unlock()
    }
    image.onerror = () => { setError('The original sketch could not load.'); unlock() }
    image.src = `${imageUrl}?variant=sketch`
  }

  async function save() {
    if (!enabled || !canvas.current || !ready || busyRef.current || !edited) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      const png = canvas.current.toDataURL('image/png').split(',')[1]
      const response = await fetch('/api/student/characters', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: character.id, png }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Your colours could not be saved.')
      setEdited(false)
      setStatus('Colours saved to your gallery.')
      router.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your colours could not be saved.')
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <div className="colour-board">
      <p className="colour-name">{character.title}</p>
      <div className="colour-paper" data-cursor-off>
        <canvas ref={canvas} aria-label={`Colouring canvas for ${character.title}`} aria-describedby={enabled ? 'colour-board-help' : 'colour-board-help colour-board-paused'} aria-disabled={!enabled} tabIndex={enabled ? 0 : -1} width={PAPER_SIZE} height={PAPER_SIZE} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onLostPointerCapture={onPointerEnd} onKeyDown={onKeyDown} onFocus={event => setShowReticle(event.currentTarget.matches(':focus-visible'))} onBlur={() => setShowReticle(false)} />
        {ready && showReticle && <span className="colour-reticle" aria-hidden="true" style={{ left: `${keyboardPoint.x / PAPER_SIZE * 100}%`, top: `${keyboardPoint.y / PAPER_SIZE * 100}%` }} />}
        {!ready && !error && <p className="colour-loading" role="status">Loading your sketch…</p>}
      </div>
      <div className="colour-toolbar" role="group" aria-label="Colouring tools">
        <button type="button" aria-pressed={tool === 'fill'} disabled={!enabled || !ready || busy} onClick={() => setTool('fill')}><PaintBucket size={16} aria-hidden="true" /> Fill</button>
        <button type="button" aria-pressed={tool === 'brush'} disabled={!enabled || !ready || busy} onClick={() => setTool('brush')}><PencilLine size={16} aria-hidden="true" /> Brush</button>
        <button type="button" disabled={!enabled || !undoCount || busy} onClick={undo}><Undo2 size={16} aria-hidden="true" /> Undo</button>
        <button type="button" disabled={!enabled || !ready || busy} onClick={restore}><RotateCcw size={16} aria-hidden="true" /> Start over</button>
      </div>
      <div className="colour-palette" role="group" aria-label="Colour palette">
        {PALETTE.map(swatch => <button type="button" key={swatch.hex} aria-label={swatch.label} title={swatch.label} aria-pressed={colour === swatch.hex} disabled={!enabled || !ready || busy} onClick={() => setColour(swatch.hex)}><span style={{ backgroundColor: swatch.hex }} /></button>)}
        <label className="colour-custom"><span>Custom</span><input type="color" aria-label="Custom colour" value={colour} disabled={!enabled || !ready || busy} onChange={event => setColour(event.target.value)} /></label>
      </div>
      <p id="colour-board-help" className="character-help">Tap a closed area to fill it, or drag with Brush. On a keyboard, move with the arrow keys and press Space to colour.</p>
      {!enabled && <p id="colour-board-paused" className="character-feature-paused" role="status">Your educator has paused colouring. Your saved characters are still here.</p>}
      <button className="portal-button" type="button" disabled={!enabled || !ready || !edited || busy} onClick={save}><Save size={16} aria-hidden="true" /> {busy ? 'Working…' : 'Save colours'}</button>
      {error && <p className="character-error" role="alert">{error}</p>}
      <p className="character-help" role="status">{status}</p>
    </div>
  )
}
