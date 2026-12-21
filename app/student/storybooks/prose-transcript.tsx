"use client"

import { useEffect, useMemo, useRef, useState } from 'react'
import { indexProse } from '@/lib/storybook-prose-document'
import { StoryText } from './story-reader'

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

export function ProseTranscript({ saved, preview, writing }: { saved: string; preview: string; writing: boolean }) {
  const live = writing && preview.length > saved.length && preview.startsWith(saved)
  const approved = useMemo(() => indexProse(saved), [saved])
  const incoming = useMemo(() => live ? indexProse(preview) : approved, [approved, live, preview])
  const baseline = approved.text.length
  const length = incoming.text.length
  const shown = useRef(baseline)
  const [visible, setVisible] = useState(baseline)

  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    function reveal() {
      cancelAnimationFrame(frame)
      if (!live || motion.matches) {
        shown.current = length
        setVisible(length)
        return
      }
      const start = Math.max(baseline, Math.min(shown.current, length))
      const offsets = Array.from(graphemes.segment(incoming.text.slice(start)), segment => start + segment.index + segment.segment.length)
      if (!offsets.length) return
      const started = performance.now()
      const duration = Math.min(1250, Math.max(250, offsets.length * 16))
      function tick(now: number) {
        const progress = Math.min(1, (now - started) / duration)
        const end = offsets[Math.floor(progress * offsets.length) - 1] ?? start
        if (end !== shown.current) { shown.current = end; setVisible(end) }
        if (progress < 1) frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }
    reveal()
    motion.addEventListener('change', reveal)
    return () => { cancelAnimationFrame(frame); motion.removeEventListener('change', reveal) }
  }, [baseline, incoming, length, live])

  if (!length && !writing) return null
  const end = live ? Math.min(length, Math.max(baseline, visible)) : length
  const doc = end === length ? incoming.doc : incoming.slice(0, end, false)
  return <div className="story-prose-transcript font-serif" role="region" aria-label={writing ? 'Story draft in progress' : 'Saved story text'} data-writing={writing}>
    <StoryText doc={doc} />
  </div>
}
