import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { cookies } from 'next/headers'
import { Inter, Instrument_Serif } from 'next/font/google'
import { StudentAppProvider } from './student-app-provider'
import { StudioSurface } from './studio-controls'
import './student-portal.css'
import './student-cosmetics.css'
import './obsidian-studio.css'

const studioBody = Inter({ subsets: ['latin'], variable: '--student-inter' })
const studioDisplay = Instrument_Serif({ subsets: ['latin'], weight: '400', style: 'italic', variable: '--student-instrument' })

export const metadata: Metadata = {
  title: 'Student portal | shiksha.studio',
  description: 'Your Study Desk for school assessments, class resources, results and creative tools.',
  manifest: '/student/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Study Desk' },
  icons: { icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }], apple: '/student/app-icon-192.png' },
}

export const viewport: Viewport = { colorScheme: 'dark light', themeColor: '#0a0b0d' }

export default async function StudentLayout({ children }: { children: ReactNode }) {
  const theme = (await cookies()).get('student-studio-theme')?.value === 'paper' ? 'paper' : 'obsidian'
  return <div className={`${studioBody.variable} ${studioDisplay.variable}`}><StudentAppProvider><StudioSurface initialTheme={theme}>{children}</StudioSurface></StudentAppProvider></div>
}
