'use client'

import { useRef, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { gsap } from 'gsap'
import { useGSAP } from '@gsap/react'
import Lenis from 'lenis'

gsap.registerPlugin(useGSAP)

type MotionProviderProps = { children: ReactNode }

export function MotionProvider({ children }: MotionProviderProps) {
  const scope = useRef<HTMLDivElement>(null)
  const pathname = usePathname()

  useGSAP(() => {
    const media = gsap.matchMedia()
    media.add('(prefers-reduced-motion: no-preference)', () => {
      const examRoute = /^\/student\/assessments\/[^/]+/.test(pathname)
      if (pathname === '/student/typing' || examRoute) return

      const lenis = new Lenis({
        autoRaf: false,
        anchors: true,
        prevent: node => node.hasAttribute('data-lenis-prevent') || Boolean(node.closest('dialog[open], [role="dialog"][aria-modal="true"]')),
      })
      const update = (time: number) => lenis.raf(time * 1000)
      gsap.ticker.lagSmoothing(0)
      gsap.ticker.add(update)

      return () => {
        gsap.ticker.remove(update)
        lenis.destroy()
      }
    })
    return () => media.revert()
  }, { scope, dependencies: [pathname], revertOnUpdate: true })

  return <div ref={scope} className="student-motion-provider">{children}</div>
}
