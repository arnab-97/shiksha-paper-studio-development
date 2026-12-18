import Link from 'next/link'
import { BookOpen, BookOpenCheck, ClipboardList, FolderOpen, LibraryBig, LogOut, NotebookPen } from 'lucide-react'
import { isChristmasSeason } from './christmas-season'
import { StudentAvatarImage } from './student-avatar-image'

type PortalSection = 'assessments' | 'resources' | 'results' | 'chat' | 'characters' | 'typing' | 'profile' | 'storybooks' | 'library'

const PORTAL_SECTIONS = [
  { id: 'assessments', label: 'Study desk', href: '/student/assessments', icon: NotebookPen },
  { id: 'resources', label: 'Resources', href: '/student/resources', icon: FolderOpen },
  { id: 'library', label: 'Library', href: '/student/library', icon: LibraryBig },
  { id: 'results', label: 'Results', href: '/student/results', icon: ClipboardList },
  { id: 'storybooks', label: 'Storybooks', href: '/student/storybooks', icon: BookOpen },
] as const

export function StudentPortalHeader({ studentName, current, avatarUpdatedAt, christmas = isChristmasSeason(new Date()) }: { studentName: string; current: PortalSection; avatarUpdatedAt?: string | null; christmas?: boolean }) {
  return (
    <header className="portal-header" data-season={christmas ? 'christmas' : undefined}>
      <a href="#student-main" className="portal-skip-link portal-button">Skip to content</a>
      <div className="portal-header-inner">
        <Link href="/student/assessments" className="brand-lockup portal-brand">
          <span className="brand-symbol"><BookOpenCheck size={18} aria-hidden="true" /></span>
          <span>shiksha<span className="brand-muted">.studio</span></span>
        </Link>
        <div className="portal-user">
          <Link className="portal-profile-link" href="/student/profile" aria-label={`${studentName} profile`} aria-current={current === 'profile' ? 'page' : undefined}>
            <span className="portal-avatar" aria-hidden="true">
              <StudentAvatarImage key={avatarUpdatedAt ?? 'current'} name={studentName} version={avatarUpdatedAt ?? null} />
            </span>
            <span className="portal-user-name" title={studentName}>{studentName}</span>
          </Link>
          <form action="/api/student/logout" method="post">
            <button className="portal-signout" type="submit">
              <LogOut size={16} aria-hidden="true" /> Sign out
            </button>
          </form>
        </div>
        <nav aria-label="Student portal" className="portal-nav">
          {PORTAL_SECTIONS.map(section => (
            <Link
              key={section.id}
              href={section.href}
              className="portal-nav-link"
              aria-current={section.id === current ? 'page' : undefined}
            >
              <section.icon size={17} aria-hidden="true" /> {section.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  )
}
