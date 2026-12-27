import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { StudentAppProvider } from './student-app-provider'
import './student-portal.css'
import './student-cosmetics.css'

export const metadata: Metadata = {
  title: 'Student portal | shiksha.studio',
  description: 'Your Study Desk for school assessments, class resources, results and creative tools.',
  manifest: '/student/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Study Desk' },
  icons: { icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }], apple: '/student/app-icon-192.png' },
}

export const viewport: Viewport = { colorScheme: 'dark', themeColor: '#0e131f' }

export default function StudentLayout({ children }: { children: ReactNode }) {
  return <StudentAppProvider><div className="student-surface font-sans">{children}</div></StudentAppProvider>
}
