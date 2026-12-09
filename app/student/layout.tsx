import type { ReactNode } from 'react'
import './student-portal.css'

export default function StudentLayout({ children }: { children: ReactNode }) {
  return <div className="student-surface">{children}</div>
}
