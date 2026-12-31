'use client'

import { lazy, Suspense, useId, useRef, useState } from 'react'
import { ArrowRight, Diamond, Shapes, Sparkles, X } from 'lucide-react'

const BrainBreakArcade = lazy(() => import('./brain-break-arcade'))

export function BrainBreakCard() {
  const [open, setOpen] = useState(false)
  const headingId = useId()
  const panelId = useId()
  const launcher = useRef<HTMLButtonElement>(null)

  function closeGames() {
    setOpen(false)
    launcher.current?.focus()
  }

  return (
    <section className="brain-break" aria-labelledby={headingId}>
      <div className="brain-break-intro">
        <div className="brain-break-copy">
          <span className="brain-break-eyebrow"><Shapes size={16} aria-hidden="true" /> 1–3 minute break</span>
          <h2 id={headingId}>Brain Break</h2>
          <p>Give your brain a change of pace.</p>
        </div>
        <div className="brain-break-stamp" aria-hidden="true">
          <span className="brain-break-stamp-back"><Diamond size={18} /></span>
          <span className="brain-break-stamp-front"><Sparkles size={24} /></span>
        </div>
      </div>
      <button ref={launcher} className="portal-button brain-break-launch" type="button" aria-expanded={open} aria-controls={panelId} onClick={() => open ? closeGames() : setOpen(true)}>
        {open ? <>Close games <X size={16} aria-hidden="true" /></> : <>Choose a game <ArrowRight size={16} aria-hidden="true" /></>}
      </button>
      <div id={panelId} hidden={!open}>
        {open && <Suspense fallback={<p className="brain-break-loading" role="status">Opening games…</p>}><BrainBreakArcade /></Suspense>}
      </div>
    </section>
  )
}
