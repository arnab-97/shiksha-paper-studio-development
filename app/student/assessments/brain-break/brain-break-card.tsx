'use client'

import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { ArrowRight, Diamond, Shapes, Sparkles, X } from 'lucide-react'
import './brain-break-arena.css'

const BrainBreakArcade = lazy(() => import('./brain-break-arcade'))

type Props = { studentId: string; season: boolean; canPreview: boolean }

export function BrainBreakCard(props: Props) {
  const [open, setOpen] = useState(false)
  const headingId = useId()
  const dialogId = useId()
  const launcher = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (!open) return
    const current = dialog.current
    if (!current) return
    current.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { current.close(); document.body.style.overflow = previous }
  }, [open])

  function close() {
    dialog.current?.close()
    setOpen(false)
    launcher.current?.focus()
  }

  return (
    <section className="brain-break" aria-labelledby={headingId}>
      <div className="brain-break-intro">
        <div className="brain-break-copy">
          <span className="brain-break-eyebrow"><Shapes size={16} aria-hidden="true" /> Puzzle atlas</span>
          <h2 id={headingId}>Brain Break</h2>
          <p>Give your brain a change of pace.</p>
        </div>
        <div className="brain-break-stamp" aria-hidden="true">
          <span className="brain-break-stamp-back"><Diamond size={18} /></span>
          <span className="brain-break-stamp-front"><Sparkles size={24} /></span>
        </div>
      </div>
      <button ref={launcher} className="portal-button brain-break-launch" type="button" aria-haspopup="dialog" aria-controls={dialogId} onClick={() => setOpen(true)}>Choose a game <ArrowRight size={16} aria-hidden="true" /></button>
      {open && <dialog ref={dialog} id={dialogId} className="bb-arena" aria-label="Brain Break puzzle arena" onCancel={event => { event.preventDefault(); close() }}>
        <div className="bb-top"><span><Shapes size={17} aria-hidden="true" /> Brain Break <span className="bb-top-slash">/</span> <span className="bb-top-edition">Puzzle atlas</span></span><button type="button" onClick={close} aria-label="Close Brain Break"><X size={20} aria-hidden="true" /></button></div>
        <Suspense fallback={<p className="bb-loading" role="status">Opening the atlas…</p>}><BrainBreakArcade {...props} /></Suspense>
      </dialog>}
    </section>
  )
}
