'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { Download, Paintbrush2, Snowflake, Trash2, Upload, WandSparkles } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react'
import { avatarGenderChoices, isAvatarGender, type AvatarGender } from '@/lib/student-avatar-options'
import { ManualAvatarCreator } from './manual-avatar-creator'
import { BannerScene, ProfileFrameAvatar } from './profile-artwork'
import { useProfileRewardPreview } from './profile-reward-preview'

const styles = [
  { value: 'storybook', label: 'Storybook ink', note: 'Hand-drawn lines, soft colour' },
  { value: 'cartoon', label: 'Bold cartoon', note: 'Thick outlines, bright colour' },
  { value: 'fantasy', label: 'Dreamy fantasy', note: 'Flowing details, magical colour' },
] as const

type AvatarStyle = (typeof styles)[number]['value']
type AvatarMode = 'ai' | 'manual' | 'upload'

type AvatarCreatorProps = {
  studentName: string
  initialGender: AvatarGender | null
  avatarUpdatedAt: string | null
  imagesRemaining: number | null
  imageLimit: number
  christmas: boolean
}

export function AvatarCreator({ studentName, initialGender, avatarUpdatedAt, imagesRemaining, imageLimit, christmas }: AvatarCreatorProps) {
  const router = useRouter()
  const { selection } = useProfileRewardPreview()
  const [gender, setGender] = useState<AvatarGender>(initialGender ?? 'unspecified')
  const [savedGender, setSavedGender] = useState(initialGender)
  const [savingGender, setSavingGender] = useState(false)
  const [preferenceError, setPreferenceError] = useState('')
  const [preferenceStatus, setPreferenceStatus] = useState('')
  const [description, setDescription] = useState('')
  const [style, setStyle] = useState<AvatarStyle>('storybook')
  const [mode, setMode] = useState<AvatarMode>('ai')
  const [uploadOpen, setUploadOpen] = useState(false)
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
  const preferenceDirty = gender !== savedGender
  const canGenerate = !busy && remaining !== null && remaining > 0

  const [uploadingImage, setUploadingImage] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [uploadStatus, setUploadStatus] = useState('')
  const [uploadPreview, setUploadPreview] = useState<string | null>(null)
  const [draggingFile, setDraggingFile] = useState(false)

  useEffect(() => {
    if (!uploadPreview) return
    return () => URL.revokeObjectURL(uploadPreview)
  }, [uploadPreview])

  async function saveGender(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!preferenceDirty || busy || savingGender) return
    setSavingGender(true)
    setPreferenceError('')
    setPreferenceStatus('')
    try {
      const response = await fetch('/api/student/avatar', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gender }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok || result?.gender !== gender) throw new Error(result?.error ?? 'Your avatar preference could not be saved.')
      setSavedGender(gender)
      setPreferenceStatus('Avatar preference saved. Your current picture has not changed.')
    } catch (cause) {
      setPreferenceError(cause instanceof Error ? cause.message : 'Your avatar preference could not be saved.')
    } finally {
      setSavingGender(false)
    }
  }

  function handleAvatarSaved(updatedAt: string, used?: number) {
    setAvatarVersion(updatedAt)
    if (typeof used === 'number') setRemaining(Math.max(0, imageLimit - used))
    setError('')
    setStatus('')
    setDeleteError('')
    setDeleteStatus('')
    router.refresh()
  }

  async function uploadFile(file: File) {
    setUploadError('')
    setUploadStatus('')
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setUploadError('Choose a PNG, JPG, or WebP image.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Choose an image smaller than 5 MB.')
      return
    }

    setUploadPreview(URL.createObjectURL(file))
    setUploadingImage(true)
    try {
      const response = await fetch('/api/student/avatar/upload', {
        method: 'POST',
        headers: { 'Content-Type': file.type },
        body: file,
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.error ?? 'Your picture could not be uploaded.')
      if (typeof result?.updatedAt !== 'string') throw new Error('Your picture was saved, but the profile update could not be confirmed.')
      handleAvatarSaved(result.updatedAt)
      setUploadStatus('Your new picture is saved. The previous profile image has been replaced.')
    } catch (cause) {
      setUploadError(cause instanceof Error ? cause.message : 'Your picture could not be uploaded. Please try again.')
    } finally {
      setUploadingImage(false)
    }
  }

  function uploadProfileImage(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (file) void uploadFile(file)
  }

  function handleImageDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    setDraggingFile(false)
    const file = event.dataTransfer.files[0]
    if (file) void uploadFile(file)
  }

  async function deleteAvatar() {
    if (!avatarVersion || deletingAvatar) return
    if (!window.confirm('Permanently remove your saved profile picture? This deletes its stored image data and does not restore any AI image generations used today.')) return

    setDeletingAvatar(true)
    setDeleteError('')
    setDeleteStatus('')
    try {
      const response = await fetch('/api/student/avatar', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.error ?? 'Your profile picture could not be removed.')
      setAvatarVersion(null)
      setDeleteStatus('Your saved picture was removed. Your AI image generation allowance is unchanged.')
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
        body: JSON.stringify({ description: description.trim(), style, gender, consented }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result) throw new Error(result?.error ?? 'Your avatar could not be created. Please try again.')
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
      <aside className="avatar-studio-preview" data-theme={selection.theme} aria-label="Live profile preview">
        <div className="avatar-studio-preview-banner" aria-hidden="true" key={selection.banner}><BannerScene id={selection.banner} featured /></div>
        <div className="avatar-studio-preview-content">
          <ProfileFrameAvatar frame={selection.frame} name={studentName} avatarUpdatedAt={avatarVersion} compact />
          <p className="avatar-studio-preview-kicker">Live preview</p>
          <strong>{studentName}</strong>
          <span className="avatar-studio-preview-theme">{selection.theme === 'theme-forest' ? 'Deep Forest' : selection.theme === 'theme-marigold' ? 'Marigold' : 'Slate'} theme</span>
        </div>
      </aside>
      <div className="avatar-studio-content">
      <div className="avatar-builder-heading">
        <div>
          <p className="studio-kicker">PROFILE PLAYGROUND</p>
          <h2>Make it look like you</h2>
          <p>Go hands-on with every detail, or give AI a quick idea and see what it comes back with.</p>
        </div>
        {mode === 'ai' && (
          <span className="avatar-quota" aria-label={remaining === null ? 'Daily AI image allowance unavailable' : `${remaining} of ${imageLimit} AI image generations remaining today`}>
            {remaining === null ? 'AI allowance unavailable' : `${remaining} AI generations left today`}
          </span>
        )}
      </div>

      <details className="avatar-picture-tools" open={uploadOpen || mode === 'upload'} onToggle={event => {
        const isOpen = event.currentTarget.open
        setUploadOpen(isOpen)
        if (!isOpen && mode === 'upload') setMode('ai')
      }}>
        <summary>Upload or manage a profile picture</summary>
        <div className="avatar-picture-tools-content">
          {avatarUrl && (
            <div className="avatar-current">
              <Image unoptimized src={avatarUrl} alt={`${studentName}'s profile picture`} width={112} height={112} />
              <div>
                <strong>Current profile picture</strong>
                <p>Saved to your student profile.</p>
              </div>
              <div className="avatar-current-actions">
                <a className="portal-button portal-button-secondary" href="/api/student/avatar?download=1"><Download size={16} aria-hidden="true" /> Download PNG</a>
                <button className="portal-button portal-button-secondary avatar-delete-button" type="button" onClick={deleteAvatar} disabled={deletingAvatar}>
                  <Trash2 size={16} aria-hidden="true" /> {deletingAvatar ? 'Removing…' : 'Remove picture'}
                </button>
              </div>
            </div>
          )}
          <label
            className="avatar-dropzone"
            data-dragging={draggingFile}
            data-uploading={uploadingImage}
            aria-busy={uploadingImage}
            onDragEnter={event => { event.preventDefault(); setDraggingFile(true) }}
            onDragOver={event => { event.preventDefault(); setDraggingFile(true) }}
            onDragLeave={() => setDraggingFile(false)}
            onDrop={handleImageDrop}
          >
            <span className="avatar-drop-preview">
              {uploadPreview ? <Image unoptimized src={uploadPreview} alt="Selected profile picture preview" width={64} height={64} /> : <Upload size={22} aria-hidden="true" />}
            </span>
            <span className="avatar-drop-copy">
              <strong>{uploadingImage ? 'Saving your picture…' : draggingFile ? 'Drop it here' : 'Drop a picture or browse'}</strong>
              <span id="profile-picture-help">PNG, JPG, or WebP · up to 5 MB. Saving replaces your current picture.</span>
            </span>
            <span className="portal-button portal-button-secondary avatar-drop-browse">{uploadingImage ? 'Uploading…' : 'Choose picture'}</span>
            <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" aria-label="Choose a profile picture" aria-describedby="profile-picture-help" onChange={uploadProfileImage} disabled={uploadingImage} />
          </label>
          {uploadError && <p className="character-error" role="alert">{uploadError}</p>}
          {uploadStatus && <p className="character-help" role="status">{uploadStatus}</p>}
          {deleteError && <p className="character-error" role="alert">{deleteError}</p>}
          {deleteStatus && <p className="character-help" role="status">{deleteStatus}</p>}
        </div>
      </details>

      <fieldset className="avatar-mode-fieldset" disabled={busy}>
        <legend>Pick your way to make it</legend>
        <div className="avatar-mode-options">
          <label className="avatar-mode-option" data-selected={mode === 'manual'}>
            <input type="radio" name="avatar-mode" value="manual" checked={mode === 'manual'} onChange={() => { setMode('manual'); setError(''); setStatus('') }} />
            <span className="avatar-mode-icon"><Paintbrush2 size={20} aria-hidden="true" /></span>
            <span className="avatar-mode-copy"><strong>Build it yourself</strong><small>Choose the details and watch it change</small></span>
          </label>
              <label className="avatar-mode-option" data-selected={mode === 'ai'}>
                <input type="radio" name="avatar-mode" value="ai" checked={mode === 'ai'} onChange={() => { setMode('ai'); setError(''); setStatus('') }} />
                <span className="avatar-mode-icon"><WandSparkles size={20} aria-hidden="true" /></span>
                <span className="avatar-mode-copy"><strong>Let AI sketch it</strong><small>Uses your daily AI allowance</small></span>
              </label>
              <label className="avatar-mode-option" data-selected={mode === 'upload'}>
                <input type="radio" name="avatar-mode" value="upload" checked={mode === 'upload'} onChange={() => { setMode('upload'); setUploadOpen(true); setError(''); setStatus('') }} />
                <span className="avatar-mode-icon"><Upload size={20} aria-hidden="true" /></span>
                <span className="avatar-mode-copy"><strong>Upload picture</strong><small>Use an image from your device</small></span>
              </label>
        </div>
      </fieldset>

      <form className="avatar-preference" aria-labelledby="avatar-preference-title" onSubmit={saveGender}>
        <div className="avatar-preference-copy">
          <h3 id="avatar-preference-title">Portrait appearance</h3>
          <p id="avatar-gender-help" className="character-help">{mode === 'manual' ? 'Pick a starting look. Every hairstyle and outfit stays available.' : 'This choice guides your AI sketch. It applies right away; saving it for next time is optional.'}</p>
        </div>
        <div className="avatar-preference-controls">
          <label className="avatar-select-field" htmlFor="avatar-gender">
            <span>Avatar gender (optional)</span>
            <select id="avatar-gender" value={gender} disabled={savingGender || busy} aria-describedby="avatar-gender-help" onChange={event => {
              if (isAvatarGender(event.target.value)) setGender(event.target.value)
              setPreferenceError('')
              setPreferenceStatus('')
            }}>
              {avatarGenderChoices.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
            </select>
          </label>
          {(preferenceDirty || preferenceStatus) && <button className="portal-button portal-button-secondary" type="submit" aria-disabled={!preferenceDirty || savingGender || busy}>{savingGender ? 'Saving…' : preferenceDirty ? 'Save for next time' : 'Preference saved'}</button>}
        </div>
        {preferenceError && <p className="character-error" role="alert">{preferenceError}</p>}
        {preferenceStatus && <p className="character-help" role="status">{preferenceStatus}</p>}
      </form>

      {mode === 'manual' ? (
        <ManualAvatarCreator initialSeed={studentName} gender={gender} christmas={christmas} onSaved={handleAvatarSaved} />
      ) : mode === 'upload' ? (
        <p className="avatar-field-hint">Your upload controls are open above. Pictures stay private to your student profile.</p>
      ) : (
        <form className="avatar-form avatar-sketch-form" onSubmit={submit} aria-label="AI avatar sketch">
          {christmas && <div className="avatar-season-panel">
            <Snowflake size={20} aria-hidden="true" />
            <div><strong>Christmas sketchbook</strong><p>Try a knitted scarf and a flurry of snow.</p></div>
            <button className="portal-button portal-button-secondary" type="button" disabled={!canGenerate} onClick={() => {
              setDescription('A friendly portrait with a forest-green knitted scarf, soft golden Christmas lights, and tiny snowflakes on a frosty blue backdrop.')
              setError('')
              setStatus('')
            }}>Use this idea</button>
          </div>}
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
          <p id="avatar-privacy-note" className="character-help">Cloudflare Workers AI receives your idea and avatar gender preference to create the picture. Your image is stored privately for your profile. Don&apos;t include your full name, school, contact details, or anything private.</p>
          <label className="character-consent"><input type="checkbox" checked={consented} onChange={event => setConsented(event.target.checked)} required disabled={!canGenerate} /><span>I understand and want to use AI for this avatar.</span></label>
          {busy && <p className="avatar-generating" role="status"><WandSparkles size={17} aria-hidden="true" /> Ink is finding its shape. Your picture will appear here when it&apos;s ready.</p>}
          <button className="portal-button" type="submit" disabled={!canGenerate || !consented || description.trim().length < 3}>
            <WandSparkles size={17} aria-hidden="true" /> {busy ? 'Creating your avatar…' : 'Create my avatar'}
          </button>
          {remaining === null && <p className="character-help" role="status">Your daily AI generation allowance could not load. Refresh the page before creating an AI avatar.</p>}
          {remaining === 0 && <p className="character-help" role="status">You&apos;ve used today&apos;s AI image generations. The allowance resets at midnight (India time).</p>}
          {error && <p className="character-error" role="alert">{error}</p>}
          {status && <p className="character-help" role="status">{status}</p>}
        </form>
      )}
      </div>
    </div>
  )
}
