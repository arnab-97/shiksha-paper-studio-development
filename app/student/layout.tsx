import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { StudentAppProvider } from './student-app-provider'
import './student-portal.css'
import './student-cosmetics.css'
import './playground/playground.css'

export const metadata: Metadata = {
  title: 'Study Desk | shiksha.studio',
  description: 'A calm, connected Study Desk for school assessments, class resources, results, stories and community.',
  manifest: '/student/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Study Desk' },
  icons: { icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }], apple: '/student/app-icon-192.png' },
}

export const viewport: Viewport = { colorScheme: 'dark', themeColor: '#101b18' }

export default function StudentLayout({ children }: { children: ReactNode }) {
  return <StudentAppProvider><div className="student-surface font-sans">{children}</div></StudentAppProvider>
}
