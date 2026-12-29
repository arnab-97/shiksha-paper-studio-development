'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useRef } from 'react'
import { gsap } from 'gsap'
import { Flip } from 'gsap/Flip'
import { useGSAP } from '@gsap/react'
import { BookOpen, ChartNoAxesColumnIncreasing, Command, FolderOpen, Keyboard, Medal, MessagesSquare, NotebookPen, Trophy, UserRound, type LucideIcon } from 'lucide-react'
import { StudentMoreNav } from './student-more-nav'

gsap.registerPlugin(Flip, useGSAP)

export const STUDENT_COMMAND_EVENT = 'student:open-commands'

type PortalNavLink = { id: string; label: string; compact?: string; href: string; icon: LucideIcon }
type PortalNavGroup = { label: string; links: PortalNavLink[] }

const groups: PortalNavGroup[] = [
  { label: 'Study', links: [
    { id: 'assessments', label: 'Study Desk', compact: 'Desk', href: '/student/assessments', icon: NotebookPen },
    { id: 'resources', label: 'Resources', compact: 'Resources', href: '/student/resources', icon: FolderOpen },
    { id: 'results', label: 'Results', compact: 'Results', href: '/student/results', icon: ChartNoAxesColumnIncreasing },
    { id: 'community', label: 'Study Circle', compact: 'Circle', href: '/student/community', icon: MessagesSquare },
  ] },
  { label: 'Class', links: [
    { id: 'classmates', label: 'Classmates Leaderboard', href: '/student/classmates', icon: Trophy },
    { id: 'badges', label: 'My badges', href: '/student/profile?tab=badges#profile-workspace', icon: Medal },
  ] },
  { label: 'Create', links: [
    { id: 'storybooks', label: 'Storybook Studio', href: '/student/storybooks', icon: BookOpen },
  ] },
  { label: 'Practice', links: [
    { id: 'typing', label: 'Typing Practice', href: '/student/typing', icon: Keyboard },
  ] },
] as const

function activeId(pathname: string, badges: boolean) {
  if (pathname.startsWith('/student/profile')) return pathname === '/student/profile' && badges ? 'badges' : 'profile'
  if (pathname.startsWith('/student/assessments/')) return 'assessments'
  return groups.flatMap(group => group.links).find(link => pathname === link.href || pathname.startsWith(`${link.href}/`))?.id ?? 'assessments'
}

function prefetchLink(href: string, router: ReturnType<typeof useRouter>) {
  router.prefetch(href)
}

export function StudentPersistentNavigation() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()
  const root = useRef<HTMLElement>(null)
  const previousPill = useRef<ReturnType<typeof Flip.getState> | null>(null)
  const isBadgeTab = searchParams.get('tab') === 'badges'
  const current = activeId(pathname, isBadgeTab)
  const isPortalRoute = pathname !== '/student/login' && !/^\/student\/assessments\/[^/]+/.test(pathname)
    && !pathname.startsWith('/student/assessments/')

  useGSAP(() => {
    if (!previousPill.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { previousPill.current = null; return }
    const state = previousPill.current
    previousPill.current = null
    Flip.from(state, { duration: 0.38, ease: 'power3.out', absolute: false, scale: false, simple: true })
  }, { scope: root, dependencies: [current], revertOnUpdate: true })

  if (!isPortalRoute) return null

  const links = groups.flatMap(group => group.links)
  const currentLabel = links.find(link => link.id === current)?.label ?? (current === 'profile' ? 'My profile' : undefined)
  const onLinkClick = () => {
    if (!window.matchMedia('(min-width: 900px)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const activePill = root.current?.querySelector('[data-student-active-pill]')
    if (activePill) previousPill.current = Flip.getState(activePill)
  }
  const openCommandBar = () => window.dispatchEvent(new Event(STUDENT_COMMAND_EVENT))
  const linkProps = (href: string) => ({
    prefetch: false as const,
    onMouseEnter: () => prefetchLink(href, router),
    onFocus: () => prefetchLink(href, router),
    onClick: onLinkClick,
  })
  const renderLink = (link: PortalNavLink, compact = false) => {
    const Icon = link.icon
    const selected = current === link.id
    return <Link key={link.id} href={link.href} {...linkProps(link.href)} className={compact ? 'field-bottom-link' : 'field-nav-link'} aria-current={selected ? 'page' : undefined}>
      {selected && !compact && <span className="student-nav-active-pill" data-student-active-pill="true" data-flip-id="student-nav-active" aria-hidden="true" />}
      <Icon size={compact ? 19 : 18} aria-hidden="true" /><span>{compact ? link.compact ?? link.label : link.label}</span>
    </Link>
  }

  return <aside ref={root} className="student-persistent-nav" aria-label="Student workspace navigation">
    <nav aria-label="Student workspace" className="student-sidebar-nav">
      {groups.map(group => <section className="field-nav-group" key={group.label}>
        <p>{group.label}</p>
        <ul>{group.links.map(link => <li key={link.id}>{renderLink(link)}</li>)}</ul>
      </section>)}
    </nav>
    <div className="student-sidebar-footer">
      <button type="button" className="student-sidebar-command" onClick={openCommandBar}><Command size={17} aria-hidden="true" /> Search anything <kbd>Ctrl/⌘ K</kbd></button>
      <Link className="student-sidebar-profile" href="/student/profile" {...linkProps('/student/profile')} aria-current={current === 'profile' ? 'page' : undefined}><UserRound size={18} aria-hidden="true" /> My profile</Link>
    </div>
    <nav aria-label="Student workspace" className="student-mobile-nav">
      {renderLink(groups[0].links[0], true)}
      {renderLink(groups[0].links[2], true)}
      {renderLink(groups[0].links[1], true)}
      <button type="button" className="field-bottom-link" onClick={openCommandBar}><Command size={19} aria-hidden="true" /><span>Search</span></button>
      <StudentMoreNav currentLabel={currentLabel}>
        <div className="field-nav-group"><p>Study</p><ul><li>{renderLink(groups[0].links[3])}</li></ul></div>
        {groups.slice(1).map(group => <div className="field-nav-group" key={group.label}><p>{group.label}</p><ul>{group.links.map(link => <li key={link.id}>{renderLink(link)}</li>)}</ul></div>)}
        <div className="field-nav-group"><p>Account</p><ul><li><Link className="field-nav-link" href="/student/profile" {...linkProps('/student/profile')} aria-current={current === 'profile' ? 'page' : undefined}><UserRound size={18} aria-hidden="true" /> My profile</Link></li></ul></div>
      </StudentMoreNav>
    </nav>
  </aside>
}
