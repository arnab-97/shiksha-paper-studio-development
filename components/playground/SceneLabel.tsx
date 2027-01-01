'use client'

import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import { Vector3, type Group } from 'three'
import type { Point } from '@/lib/playground/types'

export function SceneLabel({ position, text, detail, kind, bubble, bubbleUntil, marked = false }: { position: Point; text: string; detail?: string; kind: 'arcade' | 'table' | 'local' | 'player' | 'friend' | 'pet'; bubble?: string; bubbleUntil?: number; marked?: boolean }) {
  const anchor = useRef<Group>(null), label = useRef<HTMLDivElement>(null), target = useRef(new Vector3())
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
    let expiry: number | undefined
    const remaining = (bubbleUntil ?? 0) - Date.now()
    if (bubble && remaining > 0) {
      const speech = document.createElement('span'); speech.className = 'pg-speech'; speech.textContent = bubble; el.append(speech)
      speech.style.animationDuration = `${remaining}ms`
      expiry = window.setTimeout(() => speech.remove(), remaining)
    }
    label.current = el; stage.append(el)
    return () => { window.clearTimeout(expiry); label.current = null; el.remove() }
  }, [gl, kind, marked, text, detail, bubble, bubbleUntil])
  useFrame(({ camera, size }) => {
    const el = label.current
    if (!el || !anchor.current) return
    anchor.current.getWorldPosition(target.current).project(camera)
    const { x, y, z } = target.current
    const visible = z < 1 && z > -1 && Math.abs(x) < 1.08 && Math.abs(y) < 1.03
    el.style.visibility = visible ? 'visible' : 'hidden'
    if (visible) el.style.transform = `translate(${(x + 1) * size.width / 2}px, ${(1 - y) * size.height / 2}px) translate(-50%, -50%)`
  })
  return <group ref={anchor} position={position} />
}
