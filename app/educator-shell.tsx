'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BellRing, BookMarked, BookOpen, ChevronDown, CircleHelp, FileCheck2, FileText, FlaskConical, LayoutDashboard, Library, LogOut, Menu, MessagesSquare, Search, Settings2, Share2, ShieldAlert, ShieldCheck, Users, Zap } from 'lucide-react'
import { StudioMark } from '@/components/studio-mark'
import { CommunityBell } from '@/components/community/notices'
import { communityName } from '@/lib/community/types'
import { signOut } from './actions'

export function sectionHref(section: string) { return `/?${new URLSearchParams({ section }).toString()}` }

export const workspaceNavigation = [
  { label: 'Overview', icon: LayoutDashboard, group: 'WORKSPACE' },
  { label: 'Textbook library', icon: Library, group: 'WORKSPACE' },
  { label: 'Question papers', icon: FileText, group: 'WORKSPACE' },
  { label: 'Online assessments', icon: FileCheck2, group: 'SCHOOL' },
  { label: 'Daily sprint', icon: Zap, group: 'SCHOOL' },
  { label: 'Missed-exam alerts', icon: BellRing, group: 'SCHOOL' },
  { label: 'Syllabus manager', icon: BookMarked, group: 'SCHOOL' },
  { label: 'Shared resources', icon: Share2, group: 'SCHOOL' },
  { label: 'Students', icon: Users, group: 'SCHOOL' },
  { label: 'Storybook moderation', icon: BookOpen, group: 'SCHOOL' },
  { label: 'Exam integrity', icon: ShieldAlert, group: 'SCHOOL' },
  { label: 'QA fixtures', icon: FlaskConical, group: 'SCHOOL' },
  { label: 'AI settings', icon: Settings2, group: 'SCHOOL' },
]

export function EducatorShell({ email, active, community, children, modal }: { email: string; active: string; community: boolean; children: ReactNode; modal?: ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const router = useRouter()
  const firstName = email.split('@')[0].split(/[._-]/)[0]
  const nav = [...workspaceNavigation, { label: communityName, icon: MessagesSquare, group: 'SCHOOL' }]
  return <main className="app-shell">
    {sidebarOpen && <button aria-label="Close navigation" className="mobile-scrim" onClick={() => setSidebarOpen(false)} />}
    <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
      <div className="brand-lockup"><StudioMark /><span>shiksha<span className="brand-muted">.studio</span></span></div>
      <div className="school-switcher"><div className="school-avatar">S</div><div className="school-meta"><strong>School workspace</strong><span>Educator account</span></div><ChevronDown size={15} /></div>
      {['WORKSPACE', 'SCHOOL'].map(group => <nav className="nav-group" aria-label={group.toLowerCase()} key={group}><span className="nav-caption">{group}</span>{nav.filter(item => item.group === group).map(item => <Link key={item.label} href={item.label === communityName ? '/community' : sectionHref(item.label)} aria-current={active === item.label ? 'page' : undefined} className={`nav-item ${active === item.label ? 'nav-active' : ''}`} onClick={() => setSidebarOpen(false)}><item.icon size={17} strokeWidth={1.8} aria-hidden="true" /><span>{item.label}</span>{item.label === 'AI settings' && <span className="nav-dot" />}</Link>)}</nav>)}
      <div className="sidebar-bottom"><div className="help-card"><span className="help-icon"><CircleHelp size={17} /></span><strong>Need a hand?</strong><p>Find your way around the workspace.</p><Link className="text-button" href={sectionHref('Textbook library')}>Explore textbooks <span aria-hidden="true">→</span></Link></div><div className="profile-row"><div className="profile-avatar">{firstName.slice(0, 1).toUpperCase()}</div><div className="profile-meta"><strong>{firstName}</strong><span>School administrator</span></div></div></div>
    </aside>
    <section className="main-panel">
      <header className="topbar">
        <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}><Menu size={19} /></button>
        <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{active}</strong></div>
        <div className="topbar-right">
          <span className="secure-label"><ShieldCheck size={15} /> Private workspace</span>
          {community && <CommunityBell role="teacher" />}
          <button className="icon-button search-button" aria-label="Open paper library search" onClick={() => router.push(sectionHref('Question papers'))}><Search size={18} /></button>
          <div className="top-avatar" aria-hidden="true">{firstName.slice(0, 1).toUpperCase()}</div>
          <form action={signOut}><button className="secondary-button sign-out-button" type="submit"><LogOut size={16} aria-hidden="true" /> Sign out</button></form>
        </div>
      </header>
      {children}
    </section>
    {modal}
  </main>
}
