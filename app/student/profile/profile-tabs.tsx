'use client'

import { useState, type KeyboardEvent, type ReactNode } from 'react'

const TABS = [
  { id: 'avatar', label: 'Avatar Studio' },
  { id: 'badges', label: 'Badges' },
  { id: 'rewards', label: 'Rewards Shop' },
] as const

type ProfileTab = (typeof TABS)[number]['id']

export function ProfileTabs({ initialTab, badgeCount, avatar, badges, rewards }: {
  initialTab: ProfileTab
  badgeCount: string
  avatar: ReactNode
  badges: ReactNode
  rewards: ReactNode
}) {
  const [active, setActive] = useState<ProfileTab>(initialTab)
  const content: Record<ProfileTab, ReactNode> = { avatar, badges, rewards }
  const label = active === 'badges' ? `Badges ${badgeCount}` : TABS.find(tab => tab.id === active)?.label ?? 'Avatar Studio'

  function navigateTabs(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const current = TABS.findIndex(tab => tab.id === active)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? TABS.length - 1 : (current + (event.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length
    const tab = TABS[next]
    if (!tab) return
    setActive(tab.id)
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }

  return <section id="profile-workspace" className="profile-workspace" aria-label="Profile and rewards">
    <div className="profile-tabs" role="tablist" aria-label="Profile sections" onKeyDown={navigateTabs}>
      {TABS.map(tab => <button
        key={tab.id}
        id={`profile-tab-${tab.id}`}
        type="button"
        role="tab"
        aria-selected={active === tab.id}
        aria-controls="profile-tab-panel"
        tabIndex={active === tab.id ? 0 : -1}
        onClick={() => setActive(tab.id)}
      >{tab.id === 'badges' ? `Badges ${badgeCount}` : tab.label}</button>)}
    </div>
    <div id="profile-tab-panel" className="profile-tab-panel" role="tabpanel" aria-labelledby={`profile-tab-${active}`} tabIndex={-1}>
      <h2 className="sr-only">{label}</h2>
      {content[active]}
    </div>
  </section>
}
