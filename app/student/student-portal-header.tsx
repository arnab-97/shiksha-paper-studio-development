import Link from 'next/link'
import { BookOpenCheck, LogOut } from 'lucide-react'

type PortalSection = 'assessments' | 'resources' | 'results' | 'chat'

const PORTAL_SECTIONS: { id: PortalSection; label: string; href: string }[] = [
  { id: 'assessments', label: 'Assessments', href: '/student/assessments' },
  { id: 'resources', label: 'Resources', href: '/student/resources' },
  { id: 'results', label: 'Results', href: '/student/results' },
  { id: 'chat', label: 'Chat', href: '/student/chat' },
]

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase()
}

export function StudentPortalHeader({ studentName, current }: { studentName: string; current: PortalSection }) {
  return (
    <header className="portal-header">
      <a href="#student-main" className="portal-skip-link portal-button">Skip to content</a>
      <div className="portal-header-inner">
        <div className="portal-masthead">
          <Link href="/student/assessments" className="brand-lockup portal-brand">
            <span className="brand-symbol"><BookOpenCheck size={18} aria-hidden="true" /></span>
            <span>shiksha<span className="brand-muted">.studio</span></span>
          </Link>
          <div className="portal-user">
            <span className="portal-avatar" aria-hidden="true">{initialsOf(studentName)}</span>
            <span className="portal-user-name" title={studentName}>{studentName}</span>
            <form action="/api/student/logout" method="post">
              <button className="portal-signout" type="submit">
                <LogOut size={16} aria-hidden="true" /> Sign out
              </button>
            </form>
          </div>
        </div>
        <nav aria-label="Student portal" className="portal-nav">
          {PORTAL_SECTIONS.map(section => (
            <Link
              key={section.id}
              href={section.href}
              className="portal-nav-link"
              aria-current={section.id === current ? 'page' : undefined}
            >
              {section.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  )
}
