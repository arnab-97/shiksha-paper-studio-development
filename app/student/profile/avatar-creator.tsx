'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { Download, Paintbrush2, Trash2, WandSparkles } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { ManualAvatarCreator } from './manual-avatar-creator'

const styles = [
  { value: 'storybook', label: 'Storybook', note: 'Soft and expressive' },
  { value: 'cartoon', label: 'Playful cartoon', note: 'Bright and bold' },
  { value: 'fantasy', label: 'Gentle fantasy', note: 'Whimsical details' },
] as const

type AvatarStyle = (typeof styles)[number]['value']
type AvatarMode = 'ai' | 'manual'

type AvatarCreatorProps = {
  studentName: string
  avatarUpdatedAt: string | null
  imagesRemaining: number | null
  imageLimit: number
}

export function AvatarCreator({ studentName, avatarUpdatedAt, imagesRemaining, imageLimit }: AvatarCreatorProps) {
  const router = useRouter()
  const [description, setDescription] = useState('')
  const [style, setStyle] = useState<AvatarStyle>('storybook')
  const [mode, setMode] = useState<AvatarMode>('ai')
  const [consented, setConsented] = useState(false)
  const [avatarVersion, setAvatarVersion] = useState(avatarUpdatedAt)
  const [remaining, setRemaining] = useState(imagesRemaining)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [deletingAvatar, setDeletingAvatar] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [deleteStatus, setDeleteStatus] = useState('')
  const locked = useRef(false)

  const avatarUrl = avatarVersion ? `/api/student/avatar?v=${encodeURIComponent(avatarVersion)}` : null
  const canGenerate = !busy && remaining !== null && remaining > 0

  function handleAvatarSaved(updatedAt: string, used: number) {
    setAvatarVersion(updatedAt)
    setRemaining(Math.max(0, imageLimit - used))
    setDeleteError('')
    setDeleteStatus('')
    router.refresh()
  }

  async function deleteAvatar() {
    if (!avatarVersion || deletingAvatar) return
    if (!window.confirm('Permanently remove your saved profile avatar? This removes its stored image data and does not restore today’s image creation allowance.')) return

    setDeletingAvatar(true)
    setDeleteError('')
    setDeleteStatus('')
    try {
      const response = await fetch('/api/student/avatar', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.error ?? 'Your saved avatar could not be removed.')
      setAvatarVersion(null)
      setDeleteStatus('Your saved avatar was removed. Today’s image creation allowance is unchanged.')
      router.refresh()
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : 'Your saved avatar could not be removed. Please try again.')
    } finally {
      setDeletingAvatar(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked.current || !canGenerate || !consented) return
    locked.current = true
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const response = await fetch('/api/student/avatar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: description.trim(), style, consented }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Your avatar could not be created.')
      const updatedAt = typeof result.updatedAt === 'string' ? result.updatedAt : new Date().toISOString()
      const used = typeof result.used === 'number' ? result.used : imageLimit - (remaining ?? 1) + 1
      handleAvatarSaved(updatedAt, used)
      setStatus('Your new avatar is saved to your profile. You can download it below.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your avatar could not be created. Please try again.')
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  return (
    <div className="avatar-builder">
      <div className="avatar-builder-heading">
        <div>
          <p className="studio-kicker">PROFILE PLAYGROUND</p>
          <h2>Make it look like you</h2>
          <p>Go hands-on with every detail, or give AI a quick idea and see what it comes back with.</p>
        </div>
        <span className="avatar-quota" aria-label={remaining === null ? 'Daily image allowance unavailable' : `${remaining} of ${imageLimit} image creations remaining today`}>
          {remaining === null ? 'Allowance unavailable' : `${remaining} of ${imageLimit} saves left today`}
        </span>
      </div>

      {avatarUrl && (
        <div className="avatar-current">
          <Image unoptimized src={avatarUrl} alt={`${studentName}'s illustrated profile avatar`} width={112} height={112} />
          <div>
            <strong>Your current look</strong>
            <p>Saved to your student profile.</p>
          </div>
          <div className="avatar-current-actions">
            <a className="portal-button portal-button-secondary" href="/api/student/avatar?download=1"><Download size={16} aria-hidden="true" /> Download PNG</a>
            <button className="portal-button portal-button-secondary avatar-delete-button" type="button" onClick={deleteAvatar} disabled={deletingAvatar}>
              <Trash2 size={16} aria-hidden="true" /> {deletingAvatar ? 'Removing…' : 'Delete avatar'}
            </button>
          </div>
        </div>
      )}
      {deleteError && <p className="character-error" role="alert">{deleteError}</p>}
      {deleteStatus && <p className="character-help" role="status">{deleteStatus}</p>}

      <fieldset className="avatar-mode-fieldset">
        <legend>Pick your way to make it</legend>
        <div className="avatar-mode-options">
          <label className="avatar-mode-option" data-selected={mode === 'manual'}>
            <input type="radio" name="avatar-mode" value="manual" checked={mode === 'manual'} onChange={() => { setMode('manual'); setError(''); setStatus('') }} />
            <span className="avatar-mode-icon"><Paintbrush2 size={20} aria-hidden="true" /></span>
            <span className="avatar-mode-copy"><strong>Build it yourself</strong><small>Choose the details, watch it change</small></span>
          </label>
          <label className="avatar-mode-option" data-selected={mode === 'ai'}>
            <input type="radio" name="avatar-mode" value="ai" checked={mode === 'ai'} onChange={() => { setMode('ai'); setError(''); setStatus('') }} />
            <span className="avatar-mode-icon"><WandSparkles size={20} aria-hidden="true" /></span>
            <span className="avatar-mode-copy"><strong>Let AI sketch it</strong><small>Describe a character or a vibe</small></span>
          </label>
        </div>
      </fieldset>

      {mode === 'manual' ? (
        <ManualAvatarCreator
          initialSeed={studentName}
          imagesRemaining={remaining}
          imageLimit={imageLimit}
          onSaved={handleAvatarSaved}
        />
      ) : (
        <form className="avatar-form" onSubmit={submit}>
          <label className="character-field" htmlFor="avatar-description">Describe your avatar
            <textarea
              id="avatar-description"
              value={description}
              onChange={event => setDescription(event.target.value)}
              placeholder="A curious fox explorer with round glasses, a blue scarf, and a friendly smile…"
              minLength={3}
              maxLength={220}
              rows={3}
              aria-describedby="avatar-description-help avatar-privacy-note"
              required
              disabled={!canGenerate}
            />
          </label>
          <p id="avatar-description-help" className="character-help">A few details about a hairstyle, outfit, favourite colours, or imaginary companion help shape the illustration.</p>
          <fieldset className="avatar-style-fieldset" disabled={!canGenerate}>
            <legend>Choose an art style</legend>
            <div className="avatar-style-options">
              {styles.map(option => (
                <label className="avatar-style-option" key={option.value} data-selected={style === option.value}>
                  <input type="radio" name="avatar-style" value={option.value} checked={style === option.value} onChange={() => setStyle(option.value)} />
                  <span><strong>{option.label}</strong><small>{option.note}</small></span>
                </label>
              ))}
            </div>
          </fieldset>
          <p id="avatar-privacy-note" className="character-help">Your idea is sent to Cloudflare Workers AI to create the picture, then the image is stored privately for your student profile. Don&apos;t include your full name, school, contact details, or anything private.</p>
          <label className="character-consent"><input type="checkbox" checked={consented} onChange={event => setConsented(event.target.checked)} required disabled={!canGenerate} /><span>I understand and want to use AI for this avatar.</span></label>
          <button className="portal-button" type="submit" disabled={!canGenerate || !consented || description.trim().length < 3}>
            <WandSparkles size={17} aria-hidden="true" /> {busy ? 'Creating your avatar…' : 'Create my avatar'}
          </button>
          {remaining === null && <p className="character-help" role="status">Your daily image allowance could not load. Refresh the page before creating an avatar.</p>}
          {remaining === 0 && <p className="character-help" role="status">You&apos;ve used today&apos;s image allowance. It resets at midnight (India time).</p>}
          {error && <p className="character-error" role="alert">{error}</p>}
          {status && <p className="character-help" role="status">{status}</p>}
        </form>
      )}
    </div>
  )
}
