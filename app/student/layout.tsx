import type { ReactNode } from 'react'
import './student-portal.css'

export const metadata = { title: 'Student portal | shiksha.studio', description: 'Your Study Desk for school assessments, class resources, results and creative tools.' }

export default function StudentLayout({ children }: { children: ReactNode }) {
  return <div className="student-surface font-sans">{children}</div>
}
