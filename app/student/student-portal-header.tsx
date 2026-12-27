import Link from 'next/link'
import { BookOpen, ChartNoAxesColumnIncreasing, FolderOpen, Keyboard, LogOut, MessagesSquare, NotebookPen, Trophy } from 'lucide-react'
import { PortalNotificationBell } from './notifications/notification-drawer'
import { ShikshaLogo } from '@/components/shiksha-logo'
import { StudentPortalAvatar } from './profile/profile-reward-preview'
import { isChristmasSeason } from './christmas-season'
import { StudentCursor } from './student-cursor'
import { StudentMoreNav } from './student-more-nav'
import { LazyCharacterSays } from './lazy-character'
import { getStudentSession } from '@/lib/student-session'
import { validStudyTheme } from '@/lib/student-cosmetics'
import { createAdminClient } from '@/lib/supabase/admin'
import { StudioProfileMeta, StudioRailToggle, StudioThemeToggle, StudioUtility } from './studio-controls'

const studioDate = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })

const PORTAL_GROUPS = [
  { label: 'Study', links: [
    { id: 'assessments', label: 'Study Desk', compact: 'Desk', href: '/student/assessments', icon: NotebookPen },
    { id: 'resources', label: 'Resources', compact: 'Resources', href: '/student/resources', icon: FolderOpen },
    { id: 'results', label: 'Results', compact: 'Results', href: '/student/results', icon: ChartNoAxesColumnIncreasing },
    { id: 'community', label: 'Study Circle', compact: 'Study Circle', href: '/student/community', icon: MessagesSquare },
  ] },
  { label: 'Class', links: [
    { id: 'classmates', label: 'Classmates Leaderboard', href: '/student/classmates', icon: Trophy },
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
        <Link className="field-nav-link" href={href} title={label} aria-label={label} aria-current={id === current ? 'page' : undefined}>
          <Icon size={18} strokeWidth={1.6} aria-hidden="true" /><span>{label}</span>
        </Link>
      </li>)}
    </ul>
  </div>
}

export async function StudentPortalHeader({ studentName, current, avatarUpdatedAt, equippedFrame: initialFrame, equippedTheme: initialTheme, classLabel, metrics, buddy }: { studentName: string; current: PortalSection; avatarUpdatedAt?: string | null; equippedFrame?: string | null; equippedTheme?: string | null; classLabel?: string; metrics?: { xp: number; stars: number; level: number; levelXp: number }; buddy?: { studentId: string; examInProgress: boolean; submittedAt: number | null } }) {
  let equippedFrame = initialFrame ?? 'frame-slate'
  let equippedTheme = validStudyTheme(initialTheme)
  const studentId = (await getStudentSession())?.studentId
  const buddyStudentId = studentId ?? buddy?.studentId
  if (studentId && (!initialFrame || !initialTheme)) {
    const { data } = await createAdminClient().from('student_progress').select('equipped_frame, equipped_theme').eq('student_id', studentId).maybeSingle()
    if (!initialFrame && data?.equipped_frame) equippedFrame = data.equipped_frame
    if (!initialTheme) equippedTheme = validStudyTheme(data?.equipped_theme)
  }
  const [study, ...tools] = PORTAL_GROUPS
  const currentTool = tools.flatMap<PortalGroup['links'][number]>(group => [...group.links]).find(link => link.id === current)
  const destinations = [...PORTAL_GROUPS.flatMap<{ label: string; href: string; group: string }>(group => group.links.map(({ label, href }) => ({ label, href, group: group.label }))),
    { label: 'Daily Sprint', href: '/student/sprint', group: 'Practice' }, { label: 'My Profile', href: '/student/profile', group: 'Account' }, { label: 'Notifications', href: '/student/notifications', group: 'Account' }]
  const section = current === 'profile' ? 'My Profile' : current === 'notifications' ? 'Notifications' : (currentTool?.label ?? study.links.find(link => link.id === current)?.label ?? 'Study Desk')
  return (
    <>
      <header className="field-shell" data-study-theme={equippedTheme}>
        <a href="#student-main" className="portal-skip-link portal-button">Skip to content</a>
        <div className="field-masthead">
          <Link href="/student/assessments" className="field-brand" aria-label="Shiksha Studio — Study Desk">
            <span className="studio-wordmark-icon"><ShikshaLogo variant="iconOnly" size={26} /></span><span className="field-brand-lockup"><strong>shiksha<span>.studio</span></strong><small>Student</small></span>
          </Link>
          <StudioRailToggle />
        </div>
        <nav id="studio-side-nav" aria-label="Student portal" className="field-desktop-nav">
          {PORTAL_GROUPS.map(group => <PortalGroupLinks key={group.label} group={group} current={current} />)}
        </nav>
        <div className="field-account">
          <Link className="field-account-profile" href="/student/profile" aria-label="My profile" aria-current={current === 'profile' ? 'page' : undefined} title="My profile">
            <StudentPortalAvatar name={studentName} version={avatarUpdatedAt} initialFrame={equippedFrame} />
            <span className="field-account-name"><strong>{studentName}</strong><StudioProfileMeta studentId={studentId} initial={metrics} classLabel={classLabel} /></span>
          </Link>
          <StudioThemeToggle />
          <form action="/api/student/logout" method="post">
            <button className="field-signout" type="submit" aria-label="Sign out" title="Sign out"><LogOut size={17} aria-hidden="true" /><span>Sign out</span></button>
          </form>
        </div>
        <nav aria-label="Student portal" className="field-bottom-nav">
          {study.links.map(({ id, compact, href, icon: Icon }) => <Link key={id} href={href} className="field-bottom-link" aria-current={id === current ? 'page' : undefined}>
            <Icon size={19} aria-hidden="true" /><span>{compact}</span>
          </Link>)}
          <StudentMoreNav currentLabel={currentTool?.label}>
            {tools.map(group => <PortalGroupLinks key={group.label} group={group} current={current} />)}
            <StudioThemeToggle />
            <Link className="field-nav-link" href="/student/profile">My profile</Link>
            <form action="/api/student/logout" method="post" className="field-more-account">
              <button className="field-signout" type="submit"><LogOut size={17} aria-hidden="true" /> Sign out</button>
            </form>
          </StudentMoreNav>
        </nav>
      </header>
      <StudioUtility section={section} date={studioDate.format(new Date()).replace(' ', ', ')} destinations={destinations} studentId={studentId} initial={metrics}><PortalNotificationBell current={current === 'notifications'} /></StudioUtility>
      {buddyStudentId && <LazyCharacterSays key={buddyStudentId} studentId={buddyStudentId} examInProgress={buddy?.examInProgress} submittedAt={buddy?.submittedAt} />}
      <StudentCursor christmas={isChristmasSeason(new Date())} />
    </>
  )
}
