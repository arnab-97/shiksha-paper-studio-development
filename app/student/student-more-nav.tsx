'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Ellipsis, X } from 'lucide-react'

export function StudentMoreNav({ currentLabel, children }: { currentLabel?: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const headingId = useId()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 900px)')
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) dialog.current?.close()
    }
    desktop.addEventListener('change', closeOnDesktop)
    return () => desktop.removeEventListener('change', closeOnDesktop)
  }, [])

  return <>
    <button ref={trigger} type="button" className="field-bottom-link" data-current={currentLabel ? '' : undefined} aria-haspopup="dialog" aria-expanded={open} onClick={() => {
      dialog.current?.showModal()
      setOpen(true)
    }}>
      <Ellipsis size={22} aria-hidden="true" /><span>More</span>
      {currentLabel && <span className="sr-only">, current page: {currentLabel}</span>}
    </button>
    <dialog ref={dialog} className="field-more-dialog" aria-labelledby={headingId} data-lenis-prevent onClick={event => {
      if (event.target === event.currentTarget) event.currentTarget.close()
    }} onClose={() => {
      setOpen(false)
      if (trigger.current?.getClientRects().length) trigger.current.focus()
    }}>
      <div className="field-more-content">
        <div className="field-more-heading">
          <h2 id={headingId}>More from Shiksha</h2>
          <button type="button" className="field-more-close" aria-label="Close menu" onClick={() => dialog.current?.close()}><X size={22} aria-hidden="true" /></button>
        </div>
        <nav aria-label="Create and practice" onClick={event => {
          if (event.target instanceof Element && event.target.closest('a')) dialog.current?.close()
        }}>{children}</nav>
      </div>
    </dialog>
  </>
}
