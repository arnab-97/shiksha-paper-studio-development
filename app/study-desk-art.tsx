'use client'

import Image from 'next/image'
import dynamic from 'next/dynamic'
import { Component, type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { cn } from '@/lib/utils'

const DeskCanvas = dynamic(() => import('./study-desk-canvas').then(module => module.DeskCanvas), { ssr: false })
const motionQuery = '(prefers-reduced-motion: reduce)'
const subscribeToMotion = (callback: () => void) => {
  const query = window.matchMedia(motionQuery)
  query.addEventListener('change', callback)
  return () => query.removeEventListener('change', callback)
}

class CanvasBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? null : this.props.children }
}

export function StudyDeskArt({ className, animate = true, eager = false }: { className?: string; animate?: boolean; eager?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const showCanvas = useCallback(() => setReady(true), [])
  const hideCanvas = useCallback(() => setFailed(true), [])
  const reducedMotion = useSyncExternalStore(subscribeToMotion, () => window.matchMedia(motionQuery).matches, () => true)
  const canAnimate = animate && !reducedMotion && !failed

  useEffect(() => {
    if (!canAnimate || !ref.current || visible) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setVisible(true)
      observer.disconnect()
    })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [canAnimate, visible])

  return (
    <div ref={ref} aria-hidden="true" className={cn('studio-desk-art', className)} data-rendered={canAnimate && visible && ready}>
      <Image className="studio-desk-poster" src="/study-desk.webp" alt="" fill loading={eager ? 'eager' : 'lazy'} sizes="(max-width: 540px) 100vw, 560px" />
      {canAnimate && visible && (
        <CanvasBoundary>
          <div className="studio-desk-canvas">
            <DeskCanvas onReady={showCanvas} onLost={hideCanvas} />
          </div>
        </CanvasBoundary>
      )}
    </div>
  )
}
