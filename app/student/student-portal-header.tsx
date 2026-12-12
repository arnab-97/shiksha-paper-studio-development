import Image from 'next/image'
import Link from 'next/link'
import { BookOpenCheck, ClipboardList, FolderOpen, Keyboard, LogOut, MessageCircle, NotebookPen, Palette } from 'lucide-react'
import { getCurrentStudentAvatarUpdatedAt } from '@/lib/student-characters'

type PortalSection = 'assessments' | 'resources' | 'results' | 'chat' | 'characters' | 'typing' | 'profile'

const PORTAL_SECTIONS = [
  { id: 'assessments', label: 'Study desk', href: '/student/assessments', icon: NotebookPen },
  { id: 'resources', label: 'Resources', href: '/student/resources', icon: FolderOpen },
  { id: 'results', label: 'Results', href: '/student/results', icon: ClipboardList },
  { id: 'chat', label: 'Chat', href: '/student/chat', icon: MessageCircle },
  { id: 'characters', label: 'Character Studio', href: '/student/characters', icon: Palette },
  { id: 'typing', label: 'Typing practice', href: '/student/typing', icon: Keyboard },
] as const

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase()
}

export async function StudentPortalHeader({ studentName, current }: { studentName: string; current: PortalSection }) {
  const avatarUpdatedAt = await getCurrentStudentAvatarUpdatedAt()
  return (
    <header className="portal-header">
      <a href="#student-main" className="portal-skip-link portal-button">Skip to content</a>
      <div className="portal-header-inner">
        <Link href="/student/assessments" className="brand-lockup portal-brand">
          <span className="brand-symbol"><BookOpenCheck size={18} aria-hidden="true" /></span>
          <span>shiksha<span className="brand-muted">.studio</span></span>
        </Link>
        <div className="portal-user">
          <Link className="portal-profile-link" href="/student/profile" aria-label={`${studentName} profile`} aria-current={current === 'profile' ? 'page' : undefined}>
            <span className="portal-avatar" aria-hidden="true">
              {avatarUpdatedAt ? <Image unoptimized src={`/api/student/avatar?v=${encodeURIComponent(avatarUpdatedAt)}`} alt="" width={36} height={36} /> : initialsOf(studentName)}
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
