import Link from 'next/link'
import { BookOpen, ChartNoAxesColumnIncreasing, FolderOpen, Keyboard, LogOut, NotebookPen } from 'lucide-react'
import { CommunityBell, StudentCommunityLink } from '@/components/community/notices'
import { StudioMark } from '@/components/studio-mark'
import { StudentAvatarImage } from './student-avatar-image'
import { isChristmasSeason } from './christmas-season'
import { StudentCursor } from './student-cursor'
import { StudentMoreNav } from './student-more-nav'

const PORTAL_GROUPS = [
  { label: 'Study', links: [
    { id: 'assessments', label: 'Study Desk', compact: 'Desk', href: '/student/assessments', icon: NotebookPen },
    { id: 'resources', label: 'Resources', compact: 'Resources', href: '/student/resources', icon: FolderOpen },
    { id: 'results', label: 'Results', compact: 'Results', href: '/student/results', icon: ChartNoAxesColumnIncreasing },
  ] },
  { label: 'Create', links: [
    { id: 'storybooks', label: 'Storybook Studio', href: '/student/storybooks', icon: BookOpen },
  ] },
  { label: 'Practice', links: [
    { id: 'typing', label: 'Typing Practice', href: '/student/typing', icon: Keyboard },
  ] },
] as const

type PortalGroup = typeof PORTAL_GROUPS[number]
type PortalSection = PortalGroup['links'][number]['id'] | 'profile' | 'notifications' | 'community'

function PortalGroupLinks({ group, current }: { group: PortalGroup; current: PortalSection }) {
  return <div className="field-nav-group">
    <p>{group.label}</p>
    <ul>
      {group.links.map(({ id, label, href, icon: Icon }) => <li key={id}>
        <Link className="field-nav-link" href={href} aria-current={id === current ? 'page' : undefined}>
          <Icon size={18} aria-hidden="true" /> {label}
        </Link>
      </li>)}
    </ul>
    {group.label === 'Study' && <StudentCommunityLink current={current === 'community'} />}
  </div>
}

export function StudentPortalHeader({ studentName, current, avatarUpdatedAt }: { studentName: string; current: PortalSection; avatarUpdatedAt?: string | null }) {
  const [study, ...tools] = PORTAL_GROUPS
  const currentTool = tools.flatMap<PortalGroup['links'][number]>(group => [...group.links]).find(link => link.id === current)
  return (
    <>
      <header className="field-shell">
        <a href="#student-main" className="portal-skip-link portal-button">Skip to content</a>
        <div className="field-masthead">
          <Link href="/student/assessments" className="field-brand" aria-label="Shiksha Studio — Study Desk">
            <StudioMark className="field-logo" />
            <span className="field-brand-name">shiksha<span>.studio</span><small>Student portal</small></span>
          </Link>
        </div>
        <nav aria-label="Student portal" className="field-desktop-nav">
          {PORTAL_GROUPS.map(group => <PortalGroupLinks key={group.label} group={group} current={current} />)}
        </nav>
        <div className="field-account">
          <div className="field-account-actions">
            <CommunityBell role="student" current={current === 'notifications'} />
            <Link className="field-account-profile" href="/student/profile" aria-label="My profile" aria-current={current === 'profile' ? 'page' : undefined}>
              <span className="field-account-avatar"><StudentAvatarImage key={avatarUpdatedAt ?? 'current'} name={studentName} version={avatarUpdatedAt} /></span>
              <span className="field-account-name"><strong>{studentName}</strong><small>My profile</small></span>
            </Link>
          </div>
          <form action="/api/student/logout" method="post">
            <button className="field-signout" type="submit"><LogOut size={17} aria-hidden="true" /> Sign out</button>
          </form>
        </div>
        <nav aria-label="Student portal" className="field-bottom-nav">
          {study.links.map(({ id, compact, href, icon: Icon }) => <Link key={id} href={href} className="field-bottom-link" aria-current={id === current ? 'page' : undefined}>
            <Icon size={19} aria-hidden="true" /><span>{compact}</span>
          </Link>)}
          <StudentMoreNav currentLabel={current === 'community' ? 'Community' : currentTool?.label}>
            <StudentCommunityLink current={current === 'community'} />
            {tools.map(group => <PortalGroupLinks key={group.label} group={group} current={current} />)}
            <form action="/api/student/logout" method="post" className="field-more-account">
              <button className="field-signout" type="submit"><LogOut size={17} aria-hidden="true" /> Sign out</button>
            </form>
          </StudentMoreNav>
        </nav>
      </header>
      <StudentCursor christmas={isChristmasSeason(new Date())} />
    </>
  )
}
