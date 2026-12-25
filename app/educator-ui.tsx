'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { CheckCircle2, LoaderCircle, TriangleAlert, X } from 'lucide-react'

export type ToastState = { tone: 'success' | 'error'; text: string } | null

export async function requestJson<T>(url: string, options?: { method?: string; body?: object }): Promise<T> {
  const response = await fetch(url, {
    method: options?.method ?? (options?.body ? 'POST' : 'GET'),
    cache: 'no-store',
    ...(options?.body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options.body) } : {}),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(typeof data?.error === 'string' ? data.error : 'Something went wrong. Please try again.')
  return data as T
}

export function Toast({ toast, onDismiss }: { toast: ToastState; onDismiss: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!toast) return
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(onDismiss, 5000)
    return () => { if (timer.current) clearTimeout(timer.current) }
  }, [toast, onDismiss])
  if (!toast) return null
  return <div className={`edu-toast edu-toast-${toast.tone}`} role={toast.tone === 'error' ? 'alert' : 'status'}>
    {toast.tone === 'error' ? <TriangleAlert size={17} aria-hidden="true" /> : <CheckCircle2 size={17} aria-hidden="true" />}
    <span>{toast.text}</span>
    <button type="button" onClick={onDismiss} aria-label="Dismiss message"><X size={15} aria-hidden="true" /></button>
  </div>
}

export function ConfirmDialog({ open, title, description, confirmLabel, busy = false, onConfirm, onCancel }: { open: boolean; title: string; description: ReactNode; confirmLabel: string; busy?: boolean; onConfirm: () => void; onCancel: () => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    cancelRef.current?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onCancel() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, busy, onCancel])
  if (!open) return null
  return <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onCancel() }}>
    <section className="create-modal edu-confirm" role="alertdialog" aria-modal="true" aria-labelledby="edu-confirm-title" aria-describedby="edu-confirm-copy">
      <p className="eyebrow">PLEASE CONFIRM</p>
      <h2 id="edu-confirm-title">{title}</h2>
      <div id="edu-confirm-copy" className="edu-confirm-copy">{description}</div>
      <div className="modal-actions">
        <button ref={cancelRef} type="button" className="secondary-button" onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="button" className="primary-button edu-danger-button" onClick={onConfirm} disabled={busy}>{busy ? <><LoaderCircle className="spin" size={15} aria-hidden="true" /> Working…</> : confirmLabel}</button>
      </div>
    </section>
  </div>
}

export function BusyButton({ busy, children, className = 'primary-button', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { busy: boolean }) {
  return <button {...props} className={className} disabled={busy || props.disabled}>{busy ? <><LoaderCircle className="spin" size={15} aria-hidden="true" /> Saving…</> : children}</button>
}
