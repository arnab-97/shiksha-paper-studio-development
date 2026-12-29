'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'

const RewardConfettiCanvas = dynamic(() => import('./reward-confetti-canvas').then(module => module.RewardConfettiCanvas), { ssr: false, loading: () => null })

type Celebration = { title: string; detail?: string }
const celebrationEvent = 'student-reward-celebration'

export function celebrateStudentReward(detail: Celebration) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<Celebration>(celebrationEvent, { detail }))
}

export function AnimatedNumber({ value, precision = 0 }: { value: number; precision?: number }) {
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
      const scale = 10 ** precision
      setDisplay(Math.round((from + (value - from) * eased) * scale) / scale)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [precision, value])

  return <span>{display.toLocaleString('en-IN', { maximumFractionDigits: precision, minimumFractionDigits: precision })}</span>
}

export function StudentRewardCelebration() {
  const [celebration, setCelebration] = useState<(Celebration & { id: number }) | null>(null)
  const sequence = useRef(0)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | undefined
    const handleCelebration = (event: Event) => {
      const detail = (event as CustomEvent<Celebration>).detail
      if (!detail || typeof detail.title !== 'string') return
      setCelebration({ ...detail, id: ++sequence.current })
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
  return <div className="reward-celebration" role="status" aria-live="polite">
    <span className="reward-confetti" aria-hidden="true"><RewardConfettiCanvas key={celebration.id} /></span>
    <span className="reward-celebration-copy"><strong>{celebration.title}</strong>{celebration.detail && <small>{celebration.detail}</small>}</span>
  </div>
}
