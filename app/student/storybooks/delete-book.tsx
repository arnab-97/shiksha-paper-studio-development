'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { api, studioRequest } from './story-controls'

export function DeleteBookButton({ id, title }: { id: string; title: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const label = title || 'Untitled story'
  async function remove() {
    if (busy || !window.confirm(`Permanently delete “${label}”? Its pages, illustrations, and generated drafts will be removed. Credits already used today stay counted.`)) return
    setBusy(true); setError('')
    try {
      await studioRequest(`${api}/${id}/delete`, {})
      router.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete this book.')
      setBusy(false)
    }
  }
  return <div className="story-shelf-delete">
    <button type="button" disabled={busy} aria-label={`Delete ${label}`} title={busy ? 'Deleting…' : 'Delete book'} onClick={() => void remove()}><Trash2 size={15} aria-hidden="true" /></button>
    {error && <span role="alert" className="sr-only">{error}</span>}
  </div>
}
