'use client'

import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import { emotes, icons } from '@/lib/playground/style'
import { worldFrame } from '@/lib/playground/store'
import { Vector3, type Group } from 'three'
import { MAX_PROXIMITY_RADIUS, type Point } from '@/lib/playground/types'

type LabelBox = { element: HTMLDivElement; x: number; y: number; halfWidth: number; priority: number }
const frames = new WeakMap<object, { time: number; visible: LabelBox[] }>()

// Retain the most useful labels when classmates line up in the camera's view.
// Widths are measured only when the text changes, never inside the render loop.
function reserve(camera: object, time: number, box: LabelBox) {
  let frame = frames.get(camera)
  if (!frame) {
    frame = { time, visible: [] }
    frames.set(camera, frame)
  }
  if (frame.time !== time) { frame.visible.length = 0; frame.time = time }
  const visible = frame.visible
  const overlaps = (other: LabelBox) =>
    Math.abs(other.x - box.x) < other.halfWidth + box.halfWidth + 3 && Math.abs(other.y - box.y) < 25
  if (box.priority < 100 && visible.some(other => other.priority >= box.priority && overlaps(other))) return false
  for (let i = visible.length - 1; i >= 0; i--) {
    if (visible[i].priority < 100 && overlaps(visible[i])) {
      visible[i].element.style.visibility = 'hidden'
      visible.splice(i, 1)
    }
  }
  visible.push(box)
  return true
}

export function SceneLabel({ actorId, position, text, detail, kind, bubble, bubbleUntil, sameTable = false, localPet = false, marked = false }: { actorId?: string; position: Point; text: string; detail?: string; kind: 'arcade' | 'table' | 'local' | 'player' | 'friend' | 'pet'; bubble?: string; bubbleUntil?: number; sameTable?: boolean; localPet?: boolean; marked?: boolean }) {
  const anchor = useRef<Group>(null), label = useRef<HTMLDivElement>(null), target = useRef(new Vector3())
  const icon = useRef<HTMLSpanElement | null>(null)
  const box = useRef<LabelBox | null>(null)
  const gl = useThree(state => state.gl)
  useLayoutEffect(() => {
    const stage = gl.domElement.closest('.pg-stage')
    if (!stage) return
    const el = document.createElement('div'), tag = document.createElement('span')
    el.className = 'pg-projected'; el.setAttribute('aria-hidden', 'true'); el.style.visibility = 'hidden'
    tag.className = kind === 'arcade' ? 'pg-projected-arcade' : `pg-player-label${kind === 'table' ? ' pg-table-label' : kind === 'pet' ? ' pg-pet-label' : ''}`
    if (kind === 'local') tag.dataset.local = 'true'
    if (marked) tag.dataset.marked = 'true'
    if (kind === 'local' || kind === 'player' || kind === 'friend') tag.append(document.createElement('i'))
    if (kind === 'table') { const crown = document.createElement('span'); crown.className = 'pg-host-crown'; tag.append(crown) }
    tag.append(document.createTextNode(text))
    if (kind === 'friend') { const star = document.createElement('span'); star.className = 'pg-friend-star'; tag.append(star) }
    if (detail) { const badge = document.createElement('small'); badge.textContent = detail; tag.append(badge) }
    el.append(tag)
    if(actorId){
      icon.current=document.createElement('span')
      icon.current.className='pg-emote'
      tag.append(icon.current)
    }
    let expiry: number | undefined
    const remaining = (bubbleUntil ?? 0) - Date.now()
    if (bubble && remaining > 0) {
      const speech = document.createElement('span'); speech.className = 'pg-speech'; speech.textContent = bubble; el.append(speech)
      speech.style.animationDuration = `${remaining}ms`
      expiry = window.setTimeout(() => speech.remove(), remaining)
    }
    label.current = el; stage.append(el)
    box.current = { element: el, x: 0, y: 0, halfWidth: tag.offsetWidth / 2, priority: 0 }
    return () => { window.clearTimeout(expiry); label.current = null; el.remove() }
  }, [gl, actorId, kind, marked, text, detail, bubble, bubbleUntil])
  useFrame(({ camera, size, clock }) => {
    const el = label.current
    if (!el || !anchor.current || !box.current) return
    anchor.current.getWorldPosition(target.current)
    if(actorId && icon.current){
      const actor=actorId===worldFrame.local?.userId?worldFrame.local:worldFrame.remotes.get(actorId)
      const glyph=actor?.emote && Date.now()-(actor.emoteAt??0)<2100 ? icons[emotes.indexOf(actor.emote)] : ''
      if(icon.current.textContent!==glyph)icon.current.textContent=glyph
    }
    const player = worldFrame.local?.position
    const d = player ? Math.hypot(target.current.x - player[0], target.current.z - player[2]) : 0
    const alpha = Math.max(0, Math.min(1, (26 - d) / 8))
    if (!alpha && !sameTable) {
      el.style.visibility = 'hidden'
      return
    }
    const tag = el.firstElementChild as HTMLElement
    tag.style.opacity = String(alpha)
    const speech = tag.nextElementSibling as HTMLElement | null
    if (speech) speech.hidden = d > MAX_PROXIMITY_RADIUS && !sameTable
    target.current.project(camera)
    const { x, y, z } = target.current
    const rect = box.current
    rect.x = (x + 1) * size.width / 2
    rect.y = (1 - y) * size.height / 2
    rect.priority = speech && !speech.hidden ? 110 : kind === 'local' ? 100 : localPet ? 97 : marked ? 90 :
      (kind === 'friend' ? 60 : kind === 'pet' ? 0 : 30) - Math.floor(d / 6)
    const visible = z < 1 && z > -1 && Math.abs(x) < 1 && Math.abs(y) < 1 && reserve(camera, clock.elapsedTime, rect)
    if (!visible) { el.style.visibility = 'hidden'; return }
    el.style.visibility = 'visible'
    el.style.transform = 'translate(' + rect.x + 'px, ' + rect.y + 'px) translate(-50%, -50%)'
  })
  return <group ref={anchor} position={position} />
}
