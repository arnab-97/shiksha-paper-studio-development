'use client'

import { Snowflake, Sparkle } from 'lucide-react'
import { useEffect, useRef } from 'react'

export function StudentCursor({ christmas }: { christmas: boolean }) {
  const layer = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = layer.current
    const follower = node?.querySelector<HTMLElement>('.student-cursor-follower')
    if (!node || !follower) return

    const media = window.matchMedia('(prefers-reduced-motion: no-preference)')
    let visible = false
    let frame = 0
    let latestPosition: { x: number; y: number } | null = null

    const allowsCursor = (event: PointerEvent) => event.pointerType === 'mouse' &&
      !(event.target instanceof Element && event.target.closest('canvas,input,textarea,select,[contenteditable],[data-cursor-off],dialog[open]'))

    const hide = () => {
      visible = false
      latestPosition = null
      if (frame) {
        cancelAnimationFrame(frame)
        frame = 0
      }
      delete node.dataset.visible
      delete node.dataset.interactive
    }

    const schedulePosition = (x: number, y: number) => {
      latestPosition = { x, y }
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        if (latestPosition) follower.style.transform = `translate3d(${latestPosition.x}px, ${latestPosition.y}px, 0)`
      })
    }

    const move = (event: PointerEvent) => {
      if (!allowsCursor(event)) {
        if (visible) hide()
        return
      }
      if (!visible) {
        node.dataset.visible = 'true'
        visible = true
      }
      schedulePosition(event.clientX, event.clientY)
      node.dataset.interactive = String(event.target instanceof Element && !!event.target.closest('a,button,[role="button"]'))
    }

    const onChange = () => {
      window.removeEventListener('pointermove', move)
      if (media.matches) window.addEventListener('pointermove', move, { passive: true })
      else hide()
    }
    const onLeave = () => hide()

    media.addEventListener('change', onChange)
    document.documentElement.addEventListener('pointerleave', onLeave)
    window.addEventListener('blur', hide)
    onChange()

    return () => {
      media.removeEventListener('change', onChange)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('blur', hide)
      window.removeEventListener('pointermove', move)
      hide()
    }
  }, [])

  const Particle = christmas ? Snowflake : Sparkle
  return <div ref={layer} className="student-cursor" data-season={christmas ? 'christmas' : undefined} aria-hidden="true">
    <span className="student-cursor-follower"><span className="student-cursor-mark"><Particle size={15} /></span></span>
  </div>
}
