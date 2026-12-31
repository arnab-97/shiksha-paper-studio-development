'use client'

import { useEffect, useRef, useState } from 'react'

export function useBrainSound(studentId: string) {
  const key = `brain-break:sound:v1:${studentId}`
  const [enabled, setEnabled] = useState(false)
  const context = useRef<AudioContext | null>(null)
  useEffect(() => {
    try { setEnabled(localStorage.getItem(key) === 'on') } catch { /* Sound is optional when storage is blocked. */ }
    return () => { void context.current?.close().catch(() => {}); context.current = null }
  }, [key])

  function arm() {
    if (typeof AudioContext === 'undefined') return null
    try {
      context.current ??= new AudioContext()
      if (context.current.state === 'suspended') void context.current.resume().catch(() => {})
      return context.current
    } catch { return null }
  }

  return {
    enabled,
    toggle() {
      if (!enabled) arm()
      setEnabled(!enabled)
      try { localStorage.setItem(key, enabled ? 'off' : 'on') } catch { /* Keep the session preference. */ }
    },
    unlock() { if (enabled) arm() },
    play(stars: number) {
      if (!enabled || !context.current || context.current.state !== 'running') return
      const audio = context.current
      for (let i = 0; i < stars; i++) {
        const when = audio.currentTime + i * .115
        const osc = audio.createOscillator(), gain = audio.createGain()
        osc.type = 'sine'
        osc.frequency.value = [523.25, 659.25, 783.99][i]
        gain.gain.setValueAtTime(.001, when)
        gain.gain.exponentialRampToValueAtTime(.075, when + .025)
        gain.gain.exponentialRampToValueAtTime(.001, when + .24)
        osc.connect(gain).connect(audio.destination)
        osc.start(when)
        osc.stop(when + .25)
      }
    },
  }
}
