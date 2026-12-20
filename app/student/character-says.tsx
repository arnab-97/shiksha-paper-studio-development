'use client'

import { ChevronDown, Grip, Minus, NotebookPen } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import useSWR from 'swr'
import { generalPipTips, validPipTips } from '@/lib/student-pip'
import { buddies, buddyIds, buddyLabel, isBuddyId, type BuddyId } from './pip-buddies'
import { MascotArt } from './pip-mascot-art'

type Position = { x: number; y: number }
type Preferences = { buddy: BuddyId; position: Position | null; expanded: boolean | null }
type Drag = { pointer: number; startX: number; startY: number; offsetX: number; offsetY: number; moved: boolean }

const storageKey = 'shiksha.study-buddy.v1'
let memory: Preferences = { buddy: 'fox', position: null, expanded: null }
const placements = [
  { label: 'Top left', x: 0, y: 0 }, { label: 'Top right', x: 1, y: 0 },
  { label: 'Bottom left', x: 0, y: 1 }, { label: 'Bottom right', x: 1, y: 1 },
] as const
const directions: Record<string, Position> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
}
const clamp = (value: number) => Math.max(0, Math.min(1, value))

function readPreferences(): Preferences {
  try {
    const raw = sessionStorage.getItem(storageKey)
    if (!raw) return memory
    const saved = JSON.parse(raw)
    if (!saved || !isBuddyId(saved.buddy)) return memory
    const position = saved.position
    return {
      buddy: saved.buddy,
      position: Number.isFinite(position?.x) && Number.isFinite(position?.y) ? { x: clamp(position.x), y: clamp(position.y) } : null,
      expanded: typeof saved.expanded === 'boolean' ? saved.expanded : null,
    }
  } catch { return memory }
}

function savePreferences(next: Partial<Preferences>) {
  memory = { ...memory, ...next }
  try { sessionStorage.setItem(storageKey, JSON.stringify(memory)) } catch { /* Keep prefs in memory when storage is blocked. */ }
}

async function fetchPipTips([url]: readonly [string, string]) {
  const response = await fetch(url, { method: 'POST', cache: 'no-store' })
  if (!response.ok) throw new Error('Could not load Pip tips.')
  const data = await response.json()
  const tips = validPipTips(data.tips)
  if (!tips) throw new Error('Pip tips are unavailable.')
  return { tips, ai: data.source === 'ai' }
}

function useVisualViewport(stage: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const viewport = window.visualViewport
    const element = stage.current
    if (!viewport || !element) return
    const resize = () => {
      element.style.setProperty('--pip-vw', `${viewport.width}px`)
      element.style.setProperty('--pip-vh', `${viewport.height}px`)
      element.style.setProperty('--pip-vx', `${viewport.offsetLeft}px`)
      element.style.setProperty('--pip-vy', `${viewport.offsetTop}px`)
    }
    resize()
    viewport.addEventListener('resize', resize)
    viewport.addEventListener('scroll', resize)
    return () => {
      viewport.removeEventListener('resize', resize)
      viewport.removeEventListener('scroll', resize)
    }
  }, [stage])
}

export function CharacterSays() {
  const instanceId = useId()
  const cardId = `${instanceId}-card`
  const positionsId = `${instanceId}-positions`
  const stage = useRef<HTMLDivElement>(null)
  const bounds = useRef<HTMLDivElement>(null)
  const widget = useRef<HTMLElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const grip = useRef<HTMLButtonElement>(null)
  const nextFocus = useRef<'launcher' | 'heading' | null>(null)
  const drag = useRef<Drag | null>(null)
  const suppressClick = useRef(false)
  const currentPosition = useRef<Position | null>(null)
  const [position, setPosition] = useState<Position | null>(null)
  const [dragging, setDragging] = useState(false)
  const [showPositions, setShowPositions] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [hasOpened, setHasOpened] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(true)
  const [buddy, setBuddy] = useState<BuddyId>('fox')
  const { data } = useSWR(hasOpened ? ['/api/student/pip', instanceId] as const : null, fetchPipTips, {
    shouldRetryOnError: false,
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  })
  const tip = (data?.tips ?? generalPipTips)[buddies[buddy].tip]

  useVisualViewport(stage)

  useEffect(() => {
    const saved = readPreferences()
    memory = saved
    const wide = matchMedia('(min-width: 1100px) and (min-height: 640px)')
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const updateMotion = () => setReducedMotion(motion.matches)
    const updateDefault = () => {
      if (memory.expanded !== null) return
      setExpanded(wide.matches)
      if (wide.matches) setHasOpened(true)
    }
    const open = saved.expanded ?? wide.matches
    currentPosition.current = saved.position
    setPosition(saved.position)
    setBuddy(saved.buddy)
    setExpanded(open)
    setHasOpened(open)
    updateMotion()
    setMounted(true)
    wide.addEventListener('change', updateDefault)
    motion.addEventListener('change', updateMotion)
    return () => {
      wide.removeEventListener('change', updateDefault)
      motion.removeEventListener('change', updateMotion)
    }
  }, [])

  useLayoutEffect(() => {
    if (nextFocus.current) {
      const target = nextFocus.current === 'heading' ? heading : launcher
      target.current?.focus({ preventScroll: true })
      nextFocus.current = null
    }
  }, [expanded])

  useEffect(() => {
    if (!expanded) return
    const dismissOnOutsidePress = (event: globalThis.PointerEvent) => {
      if (!matchMedia('(max-width: 899px)').matches || !(event.target instanceof Node) || widget.current?.contains(event.target)) return
      setExpanded(false)
      setShowPositions(false)
      savePreferences({ expanded: false })
    }
    document.addEventListener('pointerdown', dismissOnOutsidePress)
    return () => document.removeEventListener('pointerdown', dismissOnOutsidePress)
  }, [expanded])

  function toggleTip(open: boolean) {
    nextFocus.current = open ? 'heading' : 'launcher'
    setExpanded(open)
    setShowPositions(false)
    if (open) setHasOpened(true)
    savePreferences({ expanded: open })
  }

  function place(next: Position | null, persist = true) {
    currentPosition.current = next
    setPosition(next)
    if (persist) savePreferences({ position: next })
  }

  function moveTo(left: number, top: number, persist: boolean) {
    if (!bounds.current || !widget.current) return
    const available = bounds.current.getBoundingClientRect()
    const box = widget.current.getBoundingClientRect()
    const width = available.width - box.width
    const height = available.height - box.height
    place({
      x: width > 0 ? clamp((left - available.left) / width) : currentPosition.current?.x ?? 1,
      y: height > 0 ? clamp((top - available.top) / height) : currentPosition.current?.y ?? 1,
    }, persist)
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || !widget.current) return
    const box = widget.current.getBoundingClientRect()
    suppressClick.current = false
    drag.current = { pointer: event.pointerId, startX: event.clientX, startY: event.clientY, offsetX: event.clientX - box.left, offsetY: event.clientY - box.top, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    if (active?.pointer !== event.pointerId) return
    if (!active.moved) {
      if (Math.hypot(event.clientX - active.startX, event.clientY - active.startY) < 5) return
      active.moved = true
      suppressClick.current = true
      setDragging(true)
    }
    moveTo(event.clientX - active.offsetX, event.clientY - active.offsetY, false)
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    if (active?.pointer !== event.pointerId) return
    drag.current = null
    if (active.moved) {
      savePreferences({ position: currentPosition.current })
      setDragging(false)
    }
  }

  function nudge(event: KeyboardEvent<HTMLButtonElement>) {
    const direction = directions[event.key]
    if (!direction || !widget.current) return
    event.preventDefault()
    const box = widget.current.getBoundingClientRect()
    const step = event.shiftKey ? 40 : 12
    moveTo(box.left + direction.x * step, box.top + direction.y * step, true)
  }

  return <div className="pip-stage" ref={stage}>
    <div className="pip-bounds" ref={bounds}>
      <aside
        aria-label="Pip and Pals study buddy"
        className="pip-widget"
        data-expanded={expanded}
        data-placed={position !== null}
        data-dragging={dragging}
        data-ready={mounted}
        ref={widget}
        style={position ? { left: `${position.x * 100}%`, top: `${position.y * 100}%`, transform: `translate(${-position.x * 100}%, ${-position.y * 100}%)`, right: 'auto', bottom: 'auto' } : undefined}
      >
        {mounted && <MascotArt id={buddy} reducedMotion={reducedMotion} />}
        {expanded ? <div className="pip-paper" id={cardId} onKeyDown={event => {
          if (event.key !== 'Escape' || event.defaultPrevented) return
          event.stopPropagation()
          if (showPositions) {
            setShowPositions(false)
            grip.current?.focus({ preventScroll: true })
          } else {
            toggleTip(false)
          }
        }}>
          <div className="pip-paper-top">
            <span className="pip-series"><NotebookPen size={14} aria-hidden="true" /> Pip &amp; Pals</span>
            <div className="pip-actions">
              <button
                type="button" className="pip-icon pip-grip" aria-label="Move buddy" aria-expanded={showPositions}
                aria-controls={positionsId} aria-describedby={`${positionsId}-help`} ref={grip}
                onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag} onKeyDown={nudge}
                onClick={event => {
                  if (event.detail > 0 && suppressClick.current) { suppressClick.current = false; return }
                  setShowPositions(value => !value)
                }}
              ><Grip size={19} aria-hidden="true" /></button>
              <button type="button" className="pip-icon" aria-label="Minimize study tip" onClick={() => toggleTip(false)}><Minus size={19} aria-hidden="true" /></button>
            </div>
          </div>
          <span id={`${positionsId}-help`} className="sr-only">Drag or use the arrow keys to move. Activate for corner positions.</span>
          <div className="pip-positions" id={positionsId} hidden={!showPositions} aria-label="Buddy positions" role="group">
            {placements.map(({ label, ...corner }) => <button key={label} type="button" onClick={() => { grip.current?.focus({ preventScroll: true }); setShowPositions(false); place(corner) }}>{label}</button>)}
            <button type="button" onClick={() => { grip.current?.focus({ preventScroll: true }); setShowPositions(false); place(null) }}>Reset position</button>
          </div>
          <h2 tabIndex={-1} ref={heading}>{buddyLabel(buddy)}</h2>
          <p className="pip-tip" role="status" aria-atomic="true"><span className="sr-only">{buddyLabel(buddy)} says: </span>{tip}</p>
          {data?.ai && <p className="pip-note">AI study tip</p>}
          <div className="pip-picker">
            <label htmlFor={`${instanceId}-buddy`}>Choose a buddy</label>
            <div className="pip-select">
              <select id={`${instanceId}-buddy`} value={buddy} onChange={event => {
                const next = event.target.value
                if (!isBuddyId(next)) return
                setBuddy(next)
                savePreferences({ buddy: next })
              }}>
                {buddyIds.map(id => <option key={id} value={id}>{buddyLabel(id)}</option>)}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </div>
          </div>
        </div> : <button type="button" className="pip-launcher" aria-label={`Open study tip from ${buddyLabel(buddy)}`} ref={launcher} onClick={() => toggleTip(true)}>
          <NotebookPen size={17} aria-hidden="true" /> <span>Study tip</span>
        </button>}
      </aside>
    </div>
  </div>
}
