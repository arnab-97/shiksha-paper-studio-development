'use client'

import Link from 'next/link'
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { Download, Sparkles } from 'lucide-react'
import { StudentAvatarImage } from '../student-avatar-image'
import { animatedFrames } from '@/lib/student-cosmetics'
import { BannerScene, ProfileFrameAvatar } from './profile-artwork'

type PreviewSelection = { frame: string; banner: string; theme: string }
type PreviewCategory = keyof PreviewSelection
type EarnedBadge = { id: string; name: string; description: string; tier: string; earnedAt: string | null }
type PreviewContextValue = {
  selection: PreviewSelection
  previewing: { category: PreviewCategory; id: string; name: string } | null
  setPreview: (category: PreviewCategory, id: string, name: string) => void
  setEquipped: (category: PreviewCategory, id: string) => void
  resetPreview: () => void
}

const ProfileRewardPreviewContext = createContext<PreviewContextValue | null>(null)
const badgeDateFormat = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })

export function ProfileRewardPreviewProvider({ initial, children }: { initial: PreviewSelection; children: ReactNode }) {
  const [equipped, setEquippedState] = useState(initial)
  const [selection, setSelection] = useState(initial)
  const [previewing, setPreviewing] = useState<PreviewContextValue['previewing']>(null)
  const value = useMemo<PreviewContextValue>(() => ({
    selection,
    previewing,
    setPreview: (category, id, name) => {
      setSelection(current => ({ ...current, [category]: id }))
      setPreviewing({ category, id, name })
    },
    setEquipped: (category, id) => {
      const nextEquipped = { ...equipped, [category]: id }
      setEquippedState(nextEquipped)
      setSelection(nextEquipped)
      setPreviewing(null)
    },
    resetPreview: () => {
      setSelection(equipped)
      setPreviewing(null)
    },
  }), [equipped, previewing, selection])

  return <ProfileRewardPreviewContext.Provider value={value}>
    <div className="student-space-theme" data-theme={selection.theme}>
      {children}
      {previewing && <aside className="profile-preview-status" role="status" aria-live="polite">
        <span><Sparkles size={15} aria-hidden="true" /> Previewing <strong>{previewing.name}</strong></span>
        <button type="button" onClick={value.resetPreview}>Reset</button>
      </aside>}
    </div>
  </ProfileRewardPreviewContext.Provider>
}

export function useProfileRewardPreview() {
  const context = useContext(ProfileRewardPreviewContext)
  if (!context) throw new Error('Profile rewards preview must be used inside its provider.')
  return context
}

export function StudentPortalAvatar({ name, version, initialFrame }: { name: string; version?: string | null; initialFrame?: string | null }) {
  const context = useContext(ProfileRewardPreviewContext)
  const frame = context?.selection.frame ?? initialFrame ?? 'frame-slate'
  return <span className="field-account-avatar" data-frame={frame}>
    {animatedFrames.some(item => item.id === frame) && <span className="new-frame-ring" aria-hidden="true" />}
    <StudentAvatarImage key={version ?? 'current'} name={name} version={version} />
  </span>
}

export function StudentProfileSummary({ name, classLabel, studentId, avatarUpdatedAt, earnedBadges, level, levelXp, xp, stars }: { name: string; classLabel: string; studentId: string; avatarUpdatedAt: string | null; earnedBadges: EarnedBadge[]; level: number; levelXp: number; xp: number; stars: number }) {
  const { selection } = useProfileRewardPreview()
  const earned = earnedBadges.filter(badge => badge.earnedAt)
  const visibleBadges = earned.slice(0, 5)
  const hiddenCount = Math.max(0, earned.length - visibleBadges.length)

  return <section className="profile-header-hero roster-owner-hero" aria-labelledby="profile-card-title" data-theme={selection.theme}>
    <div className="profile-live-banner" key={selection.banner} aria-hidden="true"><BannerScene id={selection.banner} /></div>
    <div className="profile-summary" data-theme={selection.theme}>
      <ProfileFrameAvatar frame={selection.frame} name={name} avatarUpdatedAt={avatarUpdatedAt} alt={`${name}'s profile picture`} />
      <div className="profile-details">
        <p className="studio-kicker">STUDENT PROFILE</p>
        <h2 id="profile-card-title">{name}</h2>
        <p>{classLabel}</p>
        <p>Student ID: {studentId}</p>
        <div className="profile-progress" aria-label={`Level ${level}, ${levelXp} of 100 XP, ${stars} stars`}>
          <div className="profile-progress-heading"><strong>Level {level}</strong><span>{levelXp} / 100 XP</span></div>
          <progress value={Math.min(100, levelXp)} max={100} aria-label={`${levelXp} of 100 XP toward the next level`} />
          <div className="profile-progress-meta"><span>{xp} total XP</span><strong>{stars} stars</strong></div>
        </div>
        {visibleBadges.length > 0 && <div className="profile-earned-badges" aria-label="Earned badges">
          {visibleBadges.map(badge => <details className="profile-earned-badge" key={badge.id}>
            <summary aria-label={`${badge.tier} ${badge.name}, earned ${badge.earnedAt ? badgeDateFormat.format(new Date(badge.earnedAt)) : ''}`}>
              <span className="profile-earned-medal" data-tier={badge.tier.toLowerCase()}><Sparkles size={13} aria-hidden="true" /><span>{badge.tier}</span></span>
              <strong>{badge.name}</strong>
            </summary>
            <span className="profile-earned-tooltip"><strong>{badge.name}</strong><span>{badge.tier} · {badge.description}</span><small>Earned {badge.earnedAt ? badgeDateFormat.format(new Date(badge.earnedAt)) : ''}</small></span>
          </details>)}
          {hiddenCount > 0 && <Link className="profile-earned-more" href="#badge-shelf-heading" onClick={event => {
            event.preventDefault()
            document.getElementById('badge-shelf-heading')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
          }}>+{hiddenCount} more</Link>}
        </div>}
        <div className="field-profile-actions">
          <a className="portal-button" href="#avatar-settings">Edit avatar</a>
          {avatarUpdatedAt && <a className="portal-button portal-button-secondary profile-download" href="/api/student/avatar?download=1"><Download size={16} aria-hidden="true" /> Download picture</a>}
        </div>
      </div>
    </div>
  </section>
}
