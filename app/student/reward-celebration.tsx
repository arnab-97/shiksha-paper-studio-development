'use client'

import { useEffect, useRef, useState } from 'react'
import { Sparkles, Star } from 'lucide-react'

type Celebration = { title: string; detail?: string; intensity?: 'gentle' | 'high'; xpEarned?: number; starsEarned?: number }
const celebrationEvent = 'student-reward-celebration'

export function celebrateStudentReward(detail: Celebration) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<Celebration>(celebrationEvent, { detail }))
}

export function AnimatedNumber({ value, animateFrom }: { value: number; animateFrom?: number }) {
  const initialValue = animateFrom ?? value
  const [display, setDisplay] = useState(initialValue)
  const previous = useRef(initialValue)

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
      setCelebration({
        title: detail.title.slice(0, 100),
        detail: typeof detail.detail === 'string' ? detail.detail.slice(0, 200) : undefined,
        intensity: detail.intensity === 'high' ? 'high' : 'gentle',
        xpEarned: Number.isSafeInteger(detail.xpEarned) && (detail.xpEarned ?? 0) > 0 ? detail.xpEarned : 0,
        starsEarned: Number.isSafeInteger(detail.starsEarned) && (detail.starsEarned ?? 0) > 0 ? detail.starsEarned : 0,
      })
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
    <span className="reward-celebration-copy">
      <strong>{celebration.title}</strong>
      {(celebration.xpEarned || celebration.starsEarned) ? <span className="reward-earnings">
        {celebration.xpEarned ? <span><Sparkles size={14} aria-hidden="true" />+<AnimatedNumber value={celebration.xpEarned} animateFrom={0} /> XP</span> : null}
        {celebration.starsEarned ? <span><Star size={14} aria-hidden="true" />+<AnimatedNumber value={celebration.starsEarned} animateFrom={0} /> stars</span> : null}
      </span> : null}
      {celebration.detail && <small>{celebration.detail}</small>}
    </span>
  </div>
}
