'use client'

import Image from 'next/image'
import { useMemo, useState, type FormEvent } from 'react'
import { Dice5, Save } from 'lucide-react'
import { avatarChoices, type ManualAvatarSettings } from '@/lib/student-avatar-options'
import { createManualAvatar } from '@/lib/student-avatar-renderer'

type ManualAvatarCreatorProps = {
  initialSeed: string
  imagesRemaining: number | null
  imageLimit: number
  onSaved: (updatedAt: string, used: number) => void
}

type Choice = { value: string; label: string }

function SelectField({ id, label, value, choices, onChange, disabled = false }: {
  id: string
  label: string
  value: string
  choices: readonly Choice[]
  onChange: (value: string) => void
  disabled?: boolean
}) {
  return (
    <label className="avatar-select-field" htmlFor={id}>
      <span>{label}</span>
      <select id={id} value={value} onChange={event => onChange(event.target.value)} disabled={disabled}>
        {choices.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
      </select>
    </label>
  )
}

function ColorField({ label, value, choices, onChange, name }: {
  label: string
  value: string
  choices: readonly Choice[]
  onChange: (value: string) => void
  name: string
}) {
  return (
    <fieldset className="avatar-color-field">
      <legend>{label}</legend>
      <div className="avatar-color-options">
        {choices.map(choice => (
          <button
            key={choice.value}
            className="avatar-color-swatch"
            type="button"
            style={{ backgroundColor: `#${choice.value}` }}
            aria-label={`${name}: ${choice.label}`}
            aria-pressed={value === choice.value}
            data-selected={value === choice.value}
            title={choice.label}
            onClick={() => onChange(choice.value)}
          />
        ))}
      </div>
      <span className="avatar-color-selected">{choices.find(choice => choice.value === value)?.label}</span>
    </fieldset>
  )
}

function randomChoice<const T extends readonly Choice[]>(choices: T): T[number]['value'] {
  return choices[Math.floor(Math.random() * choices.length)].value
}

const defaults = {
  hairStyle: 'shortWaved',
  hairColor: '2c1b18',
  skinTone: 'd08b5b',
  eyes: 'happy',
  eyebrows: 'defaultNatural',
  expression: 'smile',
  accessory: 'none',
  facialHair: 'none',
  outfit: 'hoodie',
  outfitDetail: 'none',
  outfitColor: '5199e4',
  backgroundColor: 'd6e3ff',
} satisfies Omit<ManualAvatarSettings, 'seed'>

export function ManualAvatarCreator({ initialSeed, imagesRemaining, imageLimit, onSaved }: ManualAvatarCreatorProps) {
  const [settings, setSettings] = useState<ManualAvatarSettings>(() => ({
    ...defaults,
    seed: initialSeed.replace(/[^\p{L}\p{N} ._'-]/gu, '').trim().slice(0, 32) || 'my-avatar',
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const preview = useMemo(() => createManualAvatar(settings).toDataUri(), [settings])
  const canSave = !saving && imagesRemaining !== null && imagesRemaining > 0

  function updateSetting<Key extends keyof ManualAvatarSettings>(key: Key, value: ManualAvatarSettings[Key]) {
    setSettings(current => ({ ...current, [key]: value }))
  }

  function surpriseMe() {
    setSettings({
      seed: `look-${Math.random().toString(36).slice(2, 8)}`,
      hairStyle: randomChoice(avatarChoices.hairStyle),
      hairColor: randomChoice(avatarChoices.hairColor),
      skinTone: randomChoice(avatarChoices.skinTone),
      eyes: randomChoice(avatarChoices.eyes),
      eyebrows: randomChoice(avatarChoices.eyebrows),
      expression: randomChoice(avatarChoices.expression),
      accessory: randomChoice(avatarChoices.accessory),
      facialHair: randomChoice(avatarChoices.facialHair),
      outfit: randomChoice(avatarChoices.outfit),
      outfitDetail: randomChoice(avatarChoices.outfitDetail),
      outfitColor: randomChoice(avatarChoices.outfitColor),
      backgroundColor: randomChoice(avatarChoices.backgroundColor),
    })
  }

  async function saveAvatar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSave) return
    setSaving(true)
    setError('')
    setStatus('')

    try {
      const response = await fetch('/api/student/avatar/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Your avatar could not be saved.')
      if (typeof result.updatedAt !== 'string' || typeof result.used !== 'number') {
        throw new Error('Your avatar was created, but its profile update could not be confirmed. Refresh and check your profile.')
      }
      onSaved(result.updatedAt, result.used)
      setStatus('Saved. Your new look is now on your profile.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your avatar could not be saved. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const remainingLabel = imagesRemaining === null
    ? 'Daily save limit unavailable'
    : `${imagesRemaining} of ${imageLimit} image creations left today`

  return (
    <div className="avatar-manual-layout">
      <aside className="avatar-live-card" aria-label="Live avatar preview">
        <p className="avatar-live-label"><span aria-hidden="true" /> LIVE PREVIEW</p>
        <div className="avatar-live-frame">
          <Image unoptimized src={preview} alt="Preview of your custom illustrated avatar" width={280} height={280} />
        </div>
        <p className="avatar-live-note">Every tweak shows up here. Save when it feels like you.</p>
        <span className="avatar-live-stamp">MADE BY YOU</span>
      </aside>

      <form className="avatar-manual-form" onSubmit={saveAvatar}>
        <div className="avatar-manual-toolbar">
          <label className="avatar-select-field avatar-seed-field" htmlFor="avatar-seed">
            <span>Name your look</span>
            <input
              id="avatar-seed"
              className="avatar-text-input"
              value={settings.seed}
              onChange={event => updateSetting('seed', event.target.value)}
              maxLength={32}
              autoComplete="off"
              aria-describedby="avatar-seed-help"
            />
          </label>
          <button className="portal-button portal-button-secondary avatar-surprise-button" type="button" onClick={surpriseMe}>
            <Dice5 size={16} aria-hidden="true" /> Surprise me
          </button>
          <p id="avatar-seed-help" className="avatar-field-hint">A little seed for the details — it won&apos;t appear on your picture.</p>
        </div>

        <section className="avatar-edit-group" aria-labelledby="avatar-hair-title">
          <h3 id="avatar-hair-title">Hair &amp; skin</h3>
          <div className="avatar-edit-grid">
            <SelectField id="avatar-hair-style" label="Hair or headwear" value={settings.hairStyle} choices={avatarChoices.hairStyle} onChange={value => updateSetting('hairStyle', value as ManualAvatarSettings['hairStyle'])} />
            <ColorField name="Hair color" label="Hair color" value={settings.hairColor} choices={avatarChoices.hairColor} onChange={value => updateSetting('hairColor', value as ManualAvatarSettings['hairColor'])} />
            <ColorField name="Skin tone" label="Skin tone" value={settings.skinTone} choices={avatarChoices.skinTone} onChange={value => updateSetting('skinTone', value as ManualAvatarSettings['skinTone'])} />
          </div>
        </section>

        <section className="avatar-edit-group" aria-labelledby="avatar-face-title">
          <h3 id="avatar-face-title">Face &amp; expression</h3>
          <div className="avatar-edit-grid">
            <SelectField id="avatar-eyes" label="Eyes" value={settings.eyes} choices={avatarChoices.eyes} onChange={value => updateSetting('eyes', value as ManualAvatarSettings['eyes'])} />
            <SelectField id="avatar-eyebrows" label="Brows" value={settings.eyebrows} choices={avatarChoices.eyebrows} onChange={value => updateSetting('eyebrows', value as ManualAvatarSettings['eyebrows'])} />
            <SelectField id="avatar-expression" label="Expression" value={settings.expression} choices={avatarChoices.expression} onChange={value => updateSetting('expression', value as ManualAvatarSettings['expression'])} />
            <SelectField id="avatar-accessory" label="Glasses & extras" value={settings.accessory} choices={avatarChoices.accessory} onChange={value => updateSetting('accessory', value as ManualAvatarSettings['accessory'])} />
            <SelectField id="avatar-facial-hair" label="Facial hair" value={settings.facialHair} choices={avatarChoices.facialHair} onChange={value => updateSetting('facialHair', value as ManualAvatarSettings['facialHair'])} />
          </div>
        </section>

        <section className="avatar-edit-group" aria-labelledby="avatar-fit-title">
          <h3 id="avatar-fit-title">The fit</h3>
          <div className="avatar-edit-grid">
            <SelectField id="avatar-outfit" label="Outfit" value={settings.outfit} choices={avatarChoices.outfit} onChange={value => updateSetting('outfit', value as ManualAvatarSettings['outfit'])} />
            <SelectField id="avatar-outfit-detail" label="Graphic tee detail" value={settings.outfitDetail} choices={avatarChoices.outfitDetail} onChange={value => updateSetting('outfitDetail', value as ManualAvatarSettings['outfitDetail'])} disabled={settings.outfit !== 'graphicShirt'} />
            <ColorField name="Outfit color" label="Outfit color" value={settings.outfitColor} choices={avatarChoices.outfitColor} onChange={value => updateSetting('outfitColor', value as ManualAvatarSettings['outfitColor'])} />
            <ColorField name="Background" label="Background" value={settings.backgroundColor} choices={avatarChoices.backgroundColor} onChange={value => updateSetting('backgroundColor', value as ManualAvatarSettings['backgroundColor'])} />
          </div>
        </section>

        <div className="avatar-manual-submit">
          <p className="avatar-quota" aria-label={remainingLabel}>{remainingLabel}</p>
          {imagesRemaining === 0 && <p className="avatar-field-hint" role="status">You&apos;ve used today&apos;s image allowance. It resets at midnight (India time).</p>}
          {imagesRemaining === null && <p className="avatar-field-hint" role="status">Refresh your profile before saving; your daily allowance could not load.</p>}
          <button className="portal-button" type="submit" disabled={!canSave}>
            <Save size={16} aria-hidden="true" /> {saving ? 'Saving your look…' : 'Save avatar to my profile'}
          </button>
          <p className="avatar-field-hint">Only your finished image is saved. Your picks stay yours.</p>
          {error && <p className="character-error" role="alert">{error}</p>}
          {status && <p className="character-help" role="status">{status}</p>}
        </div>
      </form>
    </div>
  )
}
