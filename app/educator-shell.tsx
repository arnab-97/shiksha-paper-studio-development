'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BellRing, BookMarked, BookOpen, ChevronDown, CircleHelp, FileCheck2, FileText, FlaskConical, LayoutDashboard, Library, LogOut, Menu, MessagesSquare, PanelLeftClose, PanelLeftOpen, Search, Settings2, Share2, ShieldAlert, ShieldCheck, Users, X, Zap } from 'lucide-react'
import { ShikshaLogo } from '@/components/shiksha-logo'
import { CommunityBell } from '@/components/community/notices'
import { communityName } from '@/lib/community/types'
import { signOut } from './actions'

export function sectionHref(section: string) { return `/?${new URLSearchParams({ section }).toString()}` }

export const workspaceNavigation = [
  { label: 'Overview', icon: LayoutDashboard, group: 'Workspace' },
  { label: 'Textbook library', icon: Library, group: 'Workspace' },
  { label: 'Question papers', icon: FileText, group: 'Workspace' },
  { label: 'Online assessments', icon: FileCheck2, group: 'Teaching & Assessments' },
  { label: 'Daily sprint', icon: Zap, group: 'Teaching & Assessments' },
  { label: 'Missed-exam alerts', icon: BellRing, group: 'Teaching & Assessments' },
  { label: 'Syllabus manager', icon: BookMarked, group: 'Teaching & Assessments' },
  { label: 'Shared resources', icon: Share2, group: 'Teaching & Assessments' },
  { label: 'Students', icon: Users, group: 'Teaching & Assessments' },
  { label: 'Storybook moderation', icon: BookOpen, group: 'Moderation & Community' },
  { label: 'Exam integrity', icon: ShieldAlert, group: 'Moderation & Community' },
  { label: 'AI settings', icon: Settings2, group: 'Admin / System' },
  { label: 'QA fixtures', icon: FlaskConical, group: 'Admin / System', devOnly: true },
]

export function EducatorShell({ email, active, community, reviewCount = 0, attentionCount = 0, children, modal }: { email: string; active: string; community: boolean; reviewCount?: number; attentionCount?: number; children: ReactNode; modal?: ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const router = useRouter()
  const firstName = email.split('@')[0].split(/[._-]/)[0]
  const nav = [...workspaceNavigation, { label: communityName, icon: MessagesSquare, group: 'Moderation & Community' }]
  const groupNames = ['Workspace', 'Teaching & Assessments', 'Moderation & Community']
  const adminExpanded = active === 'AI settings' || active === 'QA fixtures'

  function renderNavigationItem(item: (typeof nav)[number]) {
    const badge = item.label === 'Question papers' ? reviewCount : item.label === 'Online assessments' ? attentionCount : 0
    return <Link key={item.label} href={item.label === communityName ? '/community' : sectionHref(item.label)} aria-current={active === item.label ? 'page' : undefined} aria-label={item.label} title={sidebarCollapsed ? item.label : undefined} className={`nav-item ${active === item.label ? 'nav-active' : ''}`} onClick={() => setSidebarOpen(false)}>
      <item.icon size={17} strokeWidth={1.8} aria-hidden="true" />
      <span className="nav-item-label">{item.label}</span>
      {item.label === 'AI settings' && <span className="nav-dot" aria-label="AI setup may be needed" />}
      {item.devOnly && <span className="dev-badge">DEV</span>}
      {badge > 0 && <span className="nav-count" aria-label={`${badge} items`}>{badge > 99 ? '99+' : badge}</span>}
    </Link>
  }

  return <main className={`app-shell ${sidebarCollapsed ? 'app-shell-collapsed' : ''}`}>
    {sidebarOpen && <button aria-label="Close navigation" className="mobile-scrim" onClick={() => setSidebarOpen(false)} />}
    <aside id="educator-sidebar" className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''} ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <div className="sidebar-brand-row">
        <Link href={sectionHref('Overview')} className="sidebar-brand-link" aria-label="Shiksha Paper Studio overview"><ShikshaLogo variant={sidebarCollapsed ? 'iconOnly' : 'full'} /></Link>
        <button type="button" className="sidebar-collapse-button" aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!sidebarCollapsed} onClick={() => setSidebarCollapsed(value => !value)}>
          {sidebarCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        </button>
      </div>
      <div className="school-switcher"><div className="school-avatar">S</div><div className="school-meta"><strong>School workspace</strong><span>Educator account</span></div><ChevronDown size={15} aria-hidden="true" /></div>
      {groupNames.map(group => <nav className="nav-group" aria-label={group} key={group}>
        <span className="nav-caption">{group}</span>
        {nav.filter(item => item.group === group).map(renderNavigationItem)}
      </nav>)}
      <details className="nav-group admin-nav-group" open={adminExpanded}>
        <summary className="nav-caption" aria-label="Admin and system tools" title={sidebarCollapsed ? 'Admin / System' : undefined}><span>Admin / System</span><ChevronDown size={13} aria-hidden="true" /></summary>
        {nav.filter(item => item.group === 'Admin / System').map(renderNavigationItem)}
      </details>
      <div className="sidebar-bottom">
        <Link className="help-link" href={sectionHref('Textbook library')} onClick={() => setSidebarOpen(false)}><CircleHelp size={16} aria-hidden="true" /><span>Need a hand? Explore textbooks</span><span aria-hidden="true">→</span></Link>
        <div className="profile-row"><div className="profile-avatar">{firstName.slice(0, 1).toUpperCase()}</div><div className="profile-meta"><strong>{firstName}</strong><span>School administrator</span></div></div>
      </div>
    </aside>
    <section className="main-panel">
      <header className="topbar">
        <button className="icon-button mobile-menu" aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={sidebarOpen} aria-controls="educator-sidebar" onClick={() => setSidebarOpen(value => !value)}>{sidebarOpen ? <X size={19} /> : <Menu size={19} />}</button>
        <Link href={sectionHref('Overview')} className="topbar-mobile-brand" aria-label="Shiksha Studio home"><ShikshaLogo variant="iconOnly" size={29} /></Link>
        <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{active}</strong></div>
        <div className="topbar-right">
          <span className="secure-label"><ShieldCheck size={15} aria-hidden="true" /> Private workspace</span>
          {community && <CommunityBell role="teacher" />}
          <button className="icon-button search-button" aria-label="Open paper library search" onClick={() => router.push(sectionHref('Question papers'))}><Search size={18} aria-hidden="true" /></button>
          <details className="account-menu">
            <summary className="top-avatar" aria-label={`Account menu for ${firstName}`} title="Account menu">{firstName.slice(0, 1).toUpperCase()}</summary>
            <div className="account-menu-panel"><strong>{firstName}</strong><span>School administrator</span><form action={signOut}><button type="submit"><LogOut size={15} aria-hidden="true" /> Sign out</button></form></div>
          </details>
        </div>
      </header>
      {children}
    </section>
    {modal}
  </main>
}
