"use client"

import { useEffect, useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Feather, Sparkles, X } from 'lucide-react'

export class StudioRequestError extends Error { constructor(message: string, readonly status: number) { super(message) } }
export async function studioRequest<T>(path: string, input?: unknown): Promise<T> {
  const response = await fetch(path, input === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) })
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new StudioRequestError(body?.error || 'This action could not finish. Try again.', response.status)
  return body as T
}
export const api = '/api/student/storybooks'
export const artSrc = (book: string, art: string, publication?: string | null, thumb?: boolean) => `${api}/${book}/art/${art}?${new URLSearchParams({ ...(publication ? { publication } : {}), ...(thumb ? { thumb: '1' } : {}) })}`

export function StoryDialog({ title, children, onClose, wide = false }: { title: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => { dialog?.close() }
  }, [])
  return <dialog ref={ref} className={`story-dialog${wide ? ' story-dialog-wide' : ''}`} aria-labelledby={id} onCancel={event => { event.preventDefault(); onClose() }}>
    <header className="story-dialog-header"><h2 id={id} className="font-serif">{title}</h2><button className="story-icon-button" aria-label="Close" onClick={onClose}><X size={20} /></button></header>
    {children}
  </dialog>
}
export function BookStarter() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function create(mode: 'manual' | 'guided') {
    setBusy(true); setError('')
    try { const { id } = await studioRequest<{ id: string }>(api, { mode }); router.push(`/student/storybooks/${id}`) }
    catch (err) { setError((err as Error).message); setBusy(false) }
  }
  return <><button type="button" className="portal-button story-primary" onClick={() => setOpen(true)}>Start a book <ArrowRight size={17} aria-hidden="true" /></button>
    {open && <StoryDialog title="Start a book" onClose={() => { if (!busy) setOpen(false) }}>
      <p className="story-muted">Both paths lead to the same writing studio.</p>
      <div className="story-start-options">
        <button type="button" disabled={busy} onClick={() => create('manual')}><Feather size={22} aria-hidden="true" /><span><strong>Write it myself</strong><small>Open a blank page and make it yours. No AI credits needed.</small></span><ArrowRight size={18} aria-hidden="true" /></button>
        <button type="button" disabled={busy} onClick={() => create('guided')}><Sparkles size={22} aria-hidden="true" /><span><strong>Start with AI</strong><small>Make an editable storyboard, then approve it before AI drafts.</small></span><ArrowRight size={18} aria-hidden="true" /></button>
      </div>{busy && <p role="status">Opening your book…</p>}{error && <p role="alert" className="story-error">{error}</p>}
    </StoryDialog>}
  </>
}
