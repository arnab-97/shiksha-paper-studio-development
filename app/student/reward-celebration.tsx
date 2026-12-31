'use client'

import { useEffect, useRef, useState } from 'react'

type Celebration = { title: string; detail?: string; intensity?: 'gentle' | 'high' }
const celebrationEvent = 'student-reward-celebration'

export function celebrateStudentReward(detail: Celebration) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<Celebration>(celebrationEvent, { detail }))
}

export function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(value)
  const previous = useRef(value)

  useEffect(() => {
    const from = previous.current
    previous.current = value
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || from === value) {
      setDisplay(value)
      return
    }
    let frame = 0
    const started = performance.now()
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / 520)
      const eased = 1 - (1 - progress) ** 3
      setDisplay(Math.round(from + (value - from) * eased))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])

  return <span>{display}</span>
}

export function StudentRewardCelebration() {
  const [celebration, setCelebration] = useState<Celebration | null>(null)

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | undefined
    const handleCelebration = (event: Event) => {
      const detail = (event as CustomEvent<Celebration>).detail
      if (!detail || typeof detail.title !== 'string') return
      setCelebration(detail)
      if (timeout) clearTimeout(timeout)
      timeout = setTimeout(() => setCelebration(null), 3200)
    }
    window.addEventListener(celebrationEvent, handleCelebration)
    return () => {
      window.removeEventListener(celebrationEvent, handleCelebration)
      if (timeout) clearTimeout(timeout)
    }
  }, [])

  if (!celebration) return null
  return <div className="reward-celebration" data-intensity={celebration.intensity ?? 'gentle'} role="status" aria-live="polite">
    <span className="reward-confetti" aria-hidden="true">{Array.from({ length: celebration.intensity === 'high' ? 22 : 14 }, (_, index) => <i key={index} style={{ '--confetti-index': index } as React.CSSProperties} />)}</span>
    <span className="reward-celebration-copy"><strong>{celebration.title}</strong>{celebration.detail && <small>{celebration.detail}</small>}</span>
  </div>
}
