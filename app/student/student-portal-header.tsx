import Link from 'next/link'
import { BookOpen, ChartNoAxesColumnIncreasing, FolderOpen, Keyboard, LogOut, Medal, MessagesSquare, NotebookPen, Trophy } from 'lucide-react'
import { PortalNotificationBell } from './notifications/notification-drawer'
import { ShikshaLogo } from '@/components/shiksha-logo'
import { StudentPortalAvatar } from './profile/profile-reward-preview'
import { isChristmasSeason } from './christmas-season'
import { StudentCursor } from './student-cursor'
import { StudentMoreNav } from './student-more-nav'
import { getStudentSession } from '@/lib/student-session'
import { validStudyTheme } from '@/lib/student-cosmetics'
import { createAdminClient } from '@/lib/supabase/admin'

const PORTAL_GROUPS = [
  { label: 'Study', links: [
    { id: 'assessments', label: 'Study Desk', compact: 'Desk', href: '/student/assessments', icon: NotebookPen },
    { id: 'resources', label: 'Resources', compact: 'Resources', href: '/student/resources', icon: FolderOpen },
    { id: 'results', label: 'Results', compact: 'Results', href: '/student/results', icon: ChartNoAxesColumnIncreasing },
    { id: 'community', label: 'Study Circle', compact: 'Study Circle', href: '/student/community', icon: MessagesSquare },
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

type PortalGroup = typeof PORTAL_GROUPS[number]
type PortalSection = PortalGroup['links'][number]['id'] | 'profile' | 'notifications'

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
  </div>
}

export async function StudentPortalHeader({ studentName, current, avatarUpdatedAt, equippedFrame: initialFrame, equippedTheme: initialTheme }: { studentName: string; current: PortalSection; avatarUpdatedAt?: string | null; equippedFrame?: string | null; equippedTheme?: string | null }) {
  let equippedFrame = initialFrame ?? 'frame-slate'
  let equippedTheme = validStudyTheme(initialTheme)
  if (!initialFrame || !initialTheme) {
    const session = await getStudentSession()
    if (session) {
      const { data } = await createAdminClient().from('student_progress').select('equipped_frame, equipped_theme').eq('student_id', session.studentId).maybeSingle()
      if (!initialFrame && data?.equipped_frame) equippedFrame = data.equipped_frame
      if (!initialTheme) equippedTheme = validStudyTheme(data?.equipped_theme)
    }
  }
  const [study, ...tools] = PORTAL_GROUPS
  const currentTool = tools.flatMap<PortalGroup['links'][number]>(group => [...group.links]).find(link => link.id === current)
  return (
    <>
      <header className="field-shell" data-study-theme={equippedTheme}>
        <a href="#student-main" className="portal-skip-link portal-button">Skip to content</a>
        <div className="field-masthead">
          <Link href="/student/assessments" className="field-brand" aria-label="Shiksha Studio — Study Desk">
            <span className="field-brand-lockup"><ShikshaLogo variant="full" size={32} /><small>Student portal</small></span>
          </Link>
        </div>
        <div className="field-account">
          <div className="field-account-actions">
            <PortalNotificationBell current={current === 'notifications'} />
            <Link className="field-account-profile" href="/student/profile" aria-label="My profile" aria-current={current === 'profile' ? 'page' : undefined}>
              <StudentPortalAvatar name={studentName} version={avatarUpdatedAt} initialFrame={equippedFrame} />
              <span className="field-account-name"><strong>{studentName}</strong><small>My profile</small></span>
            </Link>
          </div>
          <form action="/api/student/logout" method="post">
            <button className="field-signout" type="submit"><LogOut size={17} aria-hidden="true" /> Sign out</button>
          </form>
        </div>
        <nav aria-label="Student portal" className="field-desktop-nav">
          {PORTAL_GROUPS.map(group => <PortalGroupLinks key={group.label} group={group} current={current} />)}
        </nav>
        <nav aria-label="Student portal" className="field-bottom-nav">
          {study.links.map(({ id, compact, href, icon: Icon }) => <Link key={id} href={href} className="field-bottom-link" aria-current={id === current ? 'page' : undefined}>
            <Icon size={19} aria-hidden="true" /><span>{compact}</span>
          </Link>)}
          <StudentMoreNav currentLabel={currentTool?.label}>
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
