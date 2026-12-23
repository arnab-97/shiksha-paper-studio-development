'use client'

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Role } from '@/lib/community/types'
import { communityRequest } from './request'

export function DeleteCommunityPost({ role, id, onDeleted }: { role: Role; id: string; onDeleted: () => void }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    if (pending || !window.confirm('Permanently delete this post and all its comments and replies?')) return
    setPending(true); setError('')
    try { await communityRequest(role, 'delete-post', { id }) }
    catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete this post.')
      setPending(false)
      return
    }
    onDeleted()
  }

  return <div className="flex flex-wrap items-center gap-2">
    <Button type="button" size="sm" variant="destructive" disabled={pending} onClick={() => void remove()}><Trash2 data-icon="inline-start" aria-hidden="true" />{pending ? 'Deleting…' : 'Delete post'}</Button>
    {error && <span role="alert" className="text-sm text-destructive">{error}</span>}
  </div>
}
