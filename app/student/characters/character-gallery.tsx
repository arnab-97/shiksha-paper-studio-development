'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Character } from '@/lib/student-characters'

type CharacterGalleryProps = {
  characters: Character[]
  activeId: string | null
  page: number
}

export function CharacterGallery({ characters, activeId, page }: CharacterGalleryProps) {
  const router = useRouter()
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const allSelected = characters.length > 0 && selectedIds.size === characters.length

  function toggleSelection(id: string, checked: boolean) {
    setSelectedIds(current => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
    setError('')
    setStatus('')
  }

  function togglePageSelection(checked: boolean) {
    setSelectedIds(checked ? new Set(characters.map(character => character.id)) : new Set())
    setError('')
    setStatus('')
  }

  async function deleteSelected() {
    const ids = [...selectedIds]
    if (busy || ids.length === 0) return
    const imageLabel = ids.length === 1 ? 'this saved sketch' : `these ${ids.length} saved sketches`

    if (!window.confirm(`Permanently delete ${imageLabel} and any saved colouring? This removes the stored image data and cannot be undone. Your daily image allowance will not change.`)) return

    setBusy(true)
    setError('')
    setStatus('')
    try {
      const response = await fetch('/api/student/characters', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.error ?? 'The selected sketches could not be removed.')

      const deleted = typeof result?.deleted === 'number' ? result.deleted : ids.length
      setSelectedIds(new Set())
      setStatus(deleted === 0
        ? 'No matching saved sketches were found.'
        : `Removed ${deleted} ${deleted === 1 ? 'sketch' : 'sketches'}. Your daily image allowance is unchanged.`)

      if (activeId && ids.includes(activeId)) {
        const nextPage = ids.length === characters.length && page > 1 ? page - 1 : page
        router.replace(`/student/characters?page=${nextPage}#character-gallery`)
      } else {
        router.refresh()
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The selected sketches could not be removed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="character-gallery-toolbar">
        <label className="character-select-all">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={event => togglePageSelection(event.target.checked)}
            disabled={busy}
            aria-label={allSelected ? 'Deselect all sketches on this page' : 'Select all sketches on this page'}
          />
          <span>{selectedIds.size ? `${selectedIds.size} selected` : 'Select sketches to clear space'}</span>
        </label>
        {selectedIds.size > 0 && (
          <button className="portal-button character-delete-selected" type="button" onClick={deleteSelected} disabled={busy}>
            <Trash2 size={16} aria-hidden="true" /> {busy ? 'Removing…' : `Delete ${selectedIds.size} selected`}
          </button>
        )}
      </div>
      {characters.length > 0 && (
        <ul className="character-tiles">
          {characters.map(character => (
            <li key={character.id} data-selected={selectedIds.has(character.id)} data-active={activeId === character.id}>
              <label className="character-tile-select">
                <input
                  type="checkbox"
                  checked={selectedIds.has(character.id)}
                  onChange={event => toggleSelection(character.id, event.target.checked)}
                  disabled={busy}
                  aria-label={`Select ${character.title} to delete`}
                />
                <span>Select to remove</span>
              </label>
              <Link href={`/student/characters?character=${character.id}&page=${page}#colour-bench`} aria-current={activeId === character.id ? 'true' : undefined}>
                <Image unoptimized src={`/api/student/characters/${character.id}?v=${encodeURIComponent(character.updated_at)}`} alt="" width={144} height={144} />
                <span>{character.title}<ArrowRight size={16} aria-hidden="true" /></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="character-error character-gallery-feedback" role="alert">{error}</p>}
      {status && <p className="character-help character-gallery-feedback" role="status">{status}</p>}
    </>
  )
}
