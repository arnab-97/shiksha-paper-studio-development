'use client'

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { Role } from '@/lib/community/types'
import { communityRequest } from './request'

export function DeleteCommunityPost({ role, id, onDeleted }: { role: Role; id: string; onDeleted: () => void }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    if (pending || !window.confirm('Delete this discussion and its replies from Study Circle? If it was reported, safeguarding staff can still access the record.')) return
    setPending(true); setError('')
    try { await communityRequest(role, 'delete-post', { id }) }
    catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete this post.')
      setPending(false)
      return
    }
    onDeleted()
  }

  return <div className="sc-actions" style={{ borderTop: 0, paddingTop: 0, gap: 8 }}>
    <button type="button" className="sc-btn sc-btn-danger sc-btn-sm" disabled={pending} onClick={() => void remove()}><Trash2 size={15} aria-hidden="true" />{pending ? 'Deleting…' : 'Delete post'}</button>
    {error && <span role="alert" className="sc-error">{error}</span>}
  </div>
}
