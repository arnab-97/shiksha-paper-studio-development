'use client'

import { useEffect, useRef } from 'react'

export function StudentCursor() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    const media = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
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
        if (event.pointerType !== 'mouse' || (event.target instanceof Element && event.target.closest('canvas,input,textarea,select,[data-cursor-off]'))) {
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

    const onChange = () => { void update().catch(() => {}) }
    media.addEventListener('change', onChange)
    onChange()
    return () => {
      revision++
      media.removeEventListener('change', onChange)
      cleanup?.()
    }
  }, [])

  return <div ref={ref} className="student-cursor" aria-hidden="true"><span /></div>
}
