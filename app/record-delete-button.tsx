'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle, Trash2 } from 'lucide-react'

export function RecordDeleteButton({ kind, id, label }: { kind: 'textbook' | 'paper'; id: string; label: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    if (!window.confirm(`Permanently delete “${label}”? This cannot be undone.`)) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch(kind === 'textbook' ? `/api/textbooks/${id}` : `/api/papers/${id}`, { method: 'DELETE' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not delete this item.')
      router.refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not delete this item.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="record-delete-action"><button className="text-button student-delete-button" type="button" onClick={remove} disabled={busy} aria-label={`Delete ${label}`} title={`Delete ${label}`}>{busy ? <LoaderCircle size={14} className="spin" /> : <Trash2 size={14} />}{busy ? 'Deleting…' : 'Delete'}</button>{error && <span className="parse-message" role="alert">{error}</span>}</div>
}
