'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { gsap } from 'gsap'
import { Flip } from 'gsap/Flip'
import { useGSAP } from '@gsap/react'

gsap.registerPlugin(Flip, useGSAP)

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
  const router = useRouter()
  const searchParams = useSearchParams()
  const tabList = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<ProfileTab>(initialTab)
  const content: Record<ProfileTab, ReactNode> = { avatar, badges, rewards }
  const label = active === 'badges' ? `Badges ${badgeCount}` : TABS.find(tab => tab.id === active)?.label ?? 'Avatar Studio'
  const { contextSafe } = useGSAP({ scope: tabList })

  useEffect(() => {
    const requestedTab = searchParams.get('tab')
    if (requestedTab === 'badges') setActive('badges')
    else if (requestedTab === 'rewards') setActive('rewards')
    else setActive('avatar')
  }, [searchParams])

  function selectTab(next: ProfileTab) {
    if (next === active) return
    const motionReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const pill = motionReduced ? null : tabList.current?.querySelector('[data-profile-active-pill]')
    const state = pill ? Flip.getState(pill) : null
    setActive(next)
    const tabQuery = next === 'avatar' ? '' : `?tab=${next}`
    router.replace(`/student/profile${tabQuery}#profile-workspace`, { scroll: false })
    if (state) requestAnimationFrame(contextSafe(() => Flip.from(state, { duration: .36, ease: 'power3.out', absolute: false, scale: false, simple: true })))
  }

  function navigateTabs(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const current = TABS.findIndex(tab => tab.id === active)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? TABS.length - 1 : (current + (event.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length
    const tab = TABS[next]
    if (!tab) return
    selectTab(tab.id)
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }

  return <section id="profile-workspace" className="profile-workspace" aria-label="Profile and rewards">
    <div ref={tabList} className="profile-tabs" role="tablist" aria-label="Profile sections" onKeyDown={navigateTabs}>
      {TABS.map(tab => <button
        key={tab.id}
        id={`profile-tab-${tab.id}`}
        type="button"
        role="tab"
        aria-selected={active === tab.id}
        aria-controls="profile-tab-panel"
        tabIndex={active === tab.id ? 0 : -1}
        onClick={() => selectTab(tab.id)}
      >{active === tab.id && <span className="profile-active-pill" data-profile-active-pill data-flip-id="profile-tab-active" aria-hidden="true" />}<span className="profile-tab-label">{tab.id === 'badges' ? `Badges ${badgeCount}` : tab.label}</span></button>)}
    </div>
    <div id="profile-tab-panel" className="profile-tab-panel" role="tabpanel" aria-labelledby={`profile-tab-${active}`} tabIndex={-1}>
      <h2 className="sr-only">{label}</h2>
      {content[active]}
    </div>
  </section>
}
