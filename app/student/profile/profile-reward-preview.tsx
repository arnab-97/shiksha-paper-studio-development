'use client'

import Image from 'next/image'
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { Download, UserRound } from 'lucide-react'

type PreviewSelection = { frame: string; banner: string; theme: string }
type PreviewContextValue = { selection: PreviewSelection; setPreview: (category: keyof PreviewSelection, id: string) => void }

const ProfileRewardPreviewContext = createContext<PreviewContextValue | null>(null)

export function ProfileRewardPreviewProvider({ initial, children }: { initial: PreviewSelection; children: ReactNode }) {
  const [selection, setSelection] = useState(initial)
  const value = useMemo(() => ({
    selection,
    setPreview: (category: keyof PreviewSelection, id: string) => setSelection(current => ({ ...current, [category]: id })),
  }), [selection])

  return <ProfileRewardPreviewContext.Provider value={value}>{children}</ProfileRewardPreviewContext.Provider>
}

export function useProfileRewardPreview() {
  const context = useContext(ProfileRewardPreviewContext)
  if (!context) throw new Error('Profile rewards preview must be used inside its provider.')
  return context
}

export function StudentProfileSummary({ name, classLabel, studentId, avatarUpdatedAt }: { name: string; classLabel: string; studentId: string; avatarUpdatedAt: string | null }) {
  const { selection } = useProfileRewardPreview()
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase()

  return <>
    <div className="profile-live-banner" data-banner={selection.banner} aria-hidden="true"><span /></div>
    <div className="profile-summary" data-theme={selection.theme}>
      <div className="profile-avatar-preview" data-frame={selection.frame}>
        {avatarUpdatedAt ? <Image unoptimized src={`/api/student/avatar?v=${encodeURIComponent(avatarUpdatedAt)}`} alt={`${name}'s profile picture`} width={176} height={176} priority /> : <span aria-hidden="true">{initials || <UserRound />}</span>}
      </div>
      <div className="profile-details">
        <p className="studio-kicker">STUDENT PROFILE</p>
        <h2 id="profile-card-title">{name}</h2>
        <p>{classLabel}</p>
        <p>Student ID: {studentId}</p>
        <div className="field-profile-actions">
          <a className="portal-button" href="#avatar-settings">Edit avatar</a>
          {avatarUpdatedAt && <a className="portal-button portal-button-secondary profile-download" href="/api/student/avatar?download=1"><Download size={16} aria-hidden="true" /> Download picture</a>}
        </div>
      </div>
    </div>
  </>
}
