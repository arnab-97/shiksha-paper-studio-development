"use client"

import { useEffect, useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Feather, Sparkles, X } from 'lucide-react'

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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function create(mode: 'manual' | 'guided') {
    setBusy(true); setError('')
    try { const { id } = await studioRequest<{ id: string }>(api, { mode }); router.push(`/student/storybooks/${id}`) }
    catch (err) { setError((err as Error).message); setBusy(false) }
  }
  return <><div className="story-actions" aria-label="Start a book">
    <button type="button" className="portal-button story-primary" disabled={busy} onClick={() => create('manual')}><Feather size={17} aria-hidden="true" /> Write it myself</button>
    <button type="button" className="portal-button portal-button-secondary" disabled={busy} onClick={() => create('guided')}><Sparkles size={17} aria-hidden="true" /> Start with AI</button>
  </div>{busy && <p role="status">Opening your book…</p>}{error && <p role="alert" className="story-error">{error}</p>}</>
}
