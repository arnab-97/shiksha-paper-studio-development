'use client'

import { Snowflake, Sparkle } from 'lucide-react'
import { useEffect, useRef } from 'react'

const particleCount = 8

export function StudentCursor({ christmas }: { christmas: boolean }) {
  const layer = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = layer.current
    if (!node) return
    const follower = node.querySelector<HTMLElement>('.student-cursor-follower')
    if (!follower) return
    const particles = Array.from(node.querySelectorAll<HTMLElement>('.student-cursor-particle'))
    const media = window.matchMedia('(prefers-reduced-motion: no-preference)')
    const allowsCursor = (event: PointerEvent) => event.pointerType === 'mouse' &&
      !(event.target instanceof Element && event.target.closest('canvas,input,textarea,select,[contenteditable],[data-cursor-off],dialog[open]'))
    let cleanup: (() => void) | undefined
    let revision = 0

    const start = async (event: PointerEvent) => {
      const current = ++revision
      const { gsap } = await import('gsap')
      if (current !== revision || !media.matches) return
      const x = gsap.quickTo(follower, 'x', { duration: .24, ease: 'power3.out' })
      const y = gsap.quickTo(follower, 'y', { duration: .24, ease: 'power3.out' })
      let visible = false
      let index = 0
      let last = { x: 0, y: 0, time: 0 }
      const hide = () => {
        visible = false
        delete node.dataset.visible
        delete node.dataset.interactive
        gsap.killTweensOf(particles)
        gsap.set(particles, { opacity: 0 })
      }
      const move = (pointer: PointerEvent) => {
        if (!allowsCursor(pointer)) {
          if (visible) hide()
          return
        }
        const { clientX, clientY, timeStamp } = pointer
        if (!visible) {
          x(clientX, clientX)
          y(clientY, clientY)
          node.dataset.visible = 'true'
          visible = true
          last = { x: clientX, y: clientY, time: timeStamp }
        } else {
          x(clientX)
          y(clientY)
          const dx = clientX - last.x
          const dy = clientY - last.y
          if (timeStamp - last.time >= 55 && dx * dx + dy * dy >= 196) {
            const particle = particles[index++ % particles.length]
            gsap.fromTo(particle, {
              x: clientX + 8, y: clientY + 8, opacity: .75, scale: .85, rotation: index % 2 ? -18 : 18,
            }, {
              x: clientX + 8 - gsap.utils.clamp(-12, 12, dx * .25), y: clientY + (christmas ? 27 : 15),
              opacity: 0, scale: .2, rotation: index % 2 ? 48 : -48,
              duration: christmas ? .58 : .42, ease: 'power2.out', overwrite: true,
            })
            last = { x: clientX, y: clientY, time: timeStamp }
          }
        }
        node.dataset.interactive = String(pointer.target instanceof Element && !!pointer.target.closest('a,button,[role="button"]'))
      }
      window.addEventListener('pointermove', move, { passive: true })
      document.documentElement.addEventListener('pointerleave', hide)
      window.addEventListener('blur', hide)
      move(event)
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
      void start(event).catch(() => {})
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
  }, [christmas])

  const Particle = christmas ? Snowflake : Sparkle
  return (
    <div ref={layer} className="student-cursor" data-season={christmas ? 'christmas' : undefined} aria-hidden="true">
      <span className="student-cursor-follower"><span className="student-cursor-mark"><Particle size={15} /></span></span>
      {Array.from({ length: particleCount }, (_, index) => (
        <span className="student-cursor-particle" key={index}><Particle size={index % 2 ? 7 : 10} /></span>
      ))}
    </div>
  )
}
