'use client'

import { Snowflake, Sparkle } from 'lucide-react'
import { useEffect, useRef } from 'react'

export function StudentCursor() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    const media = window.matchMedia('(prefers-reduced-motion: no-preference)')
    const allowsCursor = (event: PointerEvent) => event.pointerType === 'mouse' &&
      !(event.target instanceof Element && event.target.closest('canvas,input,textarea,select,[contenteditable],[data-cursor-off]'))
    let cleanup: (() => void) | undefined
    let revision = 0

    async function update() {
      const current = ++revision
      cleanup?.()
      cleanup = undefined
      if (!media.matches) return
      const { gsap } = await import('gsap')
      if (current !== revision || !node) return
      const x = gsap.quickTo(node, 'x', { duration: .24, ease: 'power3.out' })
      const y = gsap.quickTo(node, 'y', { duration: .24, ease: 'power3.out' })
      let visible = false
      const hide = () => { visible = false; delete node.dataset.visible; delete node.dataset.interactive }
      const move = (event: PointerEvent) => {
        if (!allowsCursor(event)) {
          hide()
          return
        }
        if (!visible) {
          x(event.clientX, event.clientX)
          y(event.clientY, event.clientY)
          node.dataset.visible = 'true'
          visible = true
        } else {
          x(event.clientX)
          y(event.clientY)
        }
        node.dataset.interactive = String(event.target instanceof Element && !!event.target.closest('a,button,[role="button"]'))
      }
      window.addEventListener('pointermove', move, { passive: true })
      document.documentElement.addEventListener('pointerleave', hide)
      window.addEventListener('blur', hide)
      cleanup = () => {
        window.removeEventListener('pointermove', move)
        document.documentElement.removeEventListener('pointerleave', hide)
        window.removeEventListener('blur', hide)
        x.tween.kill()
        y.tween.kill()
        hide()
      }
    }

    const startOnMouseMove = (event: PointerEvent) => {
      if (!allowsCursor(event)) return
      window.removeEventListener('pointermove', startOnMouseMove)
      void update().catch(() => {})
    }
    const onChange = () => {
      revision++
      cleanup?.()
      cleanup = undefined
      window.removeEventListener('pointermove', startOnMouseMove)
      if (media.matches) window.addEventListener('pointermove', startOnMouseMove, { passive: true })
    }
    media.addEventListener('change', onChange)
    onChange()
    return () => {
      revision++
      media.removeEventListener('change', onChange)
      window.removeEventListener('pointermove', startOnMouseMove)
      cleanup?.()
    }
  }, [])

  return (
    <div ref={ref} className="student-cursor" aria-hidden="true">
      <span className="student-cursor-ring" />
      <div className="student-cursor-frost">
        <Snowflake size={20} />
        <Sparkle size={10} />
        <Sparkle size={8} />
      </div>
    </div>
  )
}
