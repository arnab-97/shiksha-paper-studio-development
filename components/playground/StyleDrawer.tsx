'use client'

import { accents, bags, emotes, hairColors, haircuts, icons, type Emote, type StylePrefs } from '@/lib/playground/style'
import type { Gender } from '@/lib/playground/types'

export type StyleControls = { stylePrefs: StylePrefs; changeStyle: (next: StylePrefs) => void; emote: (value: Emote) => void }
export function StyleDrawer({ gender, stylePrefs: p, changeStyle, emote }: StyleControls & { gender: Gender }) {
  const patch = (values: Partial<StylePrefs>) => changeStyle({ ...p, ...values })
  const palette = (key: 'accent' | 'hair' | 'backpack', label: string, colors: string[]) => (
    <fieldset>
      <legend>{label}</legend>
      <div className="pg-swatches">
        {colors.map((color, i) => (
          <button
            type="button"
            key={color}
            style={{ backgroundColor: color }}
            aria-label={label + ' ' + (i + 1)}
            aria-pressed={p[key] === i}
            onClick={() => patch({ [key]: i })}
          >
            {p[key] === i ? '✓' : ''}
          </button>
        ))}
      </div>
    </fieldset>
  )
  return (
    <div className="pg-style">
      <div className="pg-identity">
        <strong>{{ female: 'Girl', male: 'Boy', neutral: 'Neutral' }[gender]}</strong>
        <span>Update gender in My Profile</span>
      </div>
      <fieldset>
        <legend>Emotes · keys 1–6</legend>
        <div className="pg-wheel">
          {emotes.map((value, i) => (
            <button key={value} type="button" title={i + 1 + ' · ' + value} aria-label={value} onClick={() => emote(value)}>
              <span aria-hidden>{icons[i]}</span>
              <small>{i + 1}</small>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Hairstyle</legend>
        <div className="pg-cuts">
          {haircuts[gender].map((cut, i) => (
            <button key={cut} aria-pressed={p.haircut === i} onClick={() => patch({ haircut: i })}>
              {cut}
            </button>
          ))}
        </div>
      </fieldset>
      {palette('hair', 'Hair color', hairColors)}
      {palette('accent', 'Outfit accent', accents)}
      {palette('backpack', 'Backpack', bags)}
      <div className="pg-accessories">
        {(['glasses', 'cap', 'scarf', 'bow'] as const).map((key) =>
          key === 'bow' && gender === 'male' ? null : (
            <label key={key}>
              <input type="checkbox" checked={p[key]} onChange={(e) => patch({ [key]: e.target.checked })} />
              {{ glasses: 'Round glasses', cap: 'Campus cap', scarf: 'Cozy scarf', bow: 'Hair ribbon' }[key]}
            </label>
          )
        )}
      </div>
    </div>
  )
}
