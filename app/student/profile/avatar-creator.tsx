'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { Download, WandSparkles } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'

const styles = [
  { value: 'storybook', label: 'Storybook', note: 'Soft and expressive' },
  { value: 'cartoon', label: 'Playful cartoon', note: 'Bright and bold' },
  { value: 'fantasy', label: 'Gentle fantasy', note: 'Whimsical details' },
] as const

type AvatarStyle = (typeof styles)[number]['value']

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
  const [consented, setConsented] = useState(false)
  const [avatarVersion, setAvatarVersion] = useState(avatarUpdatedAt)
  const [remaining, setRemaining] = useState(imagesRemaining)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const locked = useRef(false)

  const avatarUrl = avatarVersion ? `/api/student/avatar?v=${encodeURIComponent(avatarVersion)}` : null
  const canGenerate = !busy && remaining !== null && remaining > 0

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
      setAvatarVersion(updatedAt)
      setRemaining(typeof result.used === 'number' ? Math.max(0, imageLimit - result.used) : remaining === null ? null : Math.max(0, remaining - 1))
      setStatus('Your new avatar is saved to your profile. You can download it below.')
      router.refresh()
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
          <p className="studio-kicker">AVATAR GENERATOR</p>
          <h2>Create your illustrated avatar</h2>
          <p>Describe a fictional character or look you like. Keep personal details out of your prompt.</p>
        </div>
        <span className="avatar-quota" aria-label={remaining === null ? 'Daily image allowance unavailable' : `${remaining} of ${imageLimit} image creations remaining today`}>
          {remaining === null ? 'Allowance unavailable' : `${remaining} of ${imageLimit} images left today`}
        </span>
      </div>

      {avatarUrl && (
        <div className="avatar-current">
          <Image unoptimized src={avatarUrl} alt={`${studentName}'s illustrated profile avatar`} width={136} height={136} />
          <a className="portal-button portal-button-secondary" href="/api/student/avatar?download=1"><Download size={16} aria-hidden="true" /> Download PNG</a>
        </div>
      )}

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
    </div>
  )
}
