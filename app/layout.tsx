import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Geist, Newsreader } from 'next/font/google'
import './globals.css'

const studioSans = Geist({ subsets: ['latin'], variable: '--studio-sans' })
const studioSerif = Newsreader({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--studio-serif', display: 'swap' })

export const metadata: Metadata = {
  title: 'Shiksha Paper Studio — Assessments for schools',
  description: 'Create and share school assessments, then give students one place to take them, find class resources and review results.',
  applicationName: 'Shiksha Paper Studio',
  icons: {
    icon: [
      { url: '/icon-light-32x32.png', media: '(prefers-color-scheme: light)' },
      { url: '/icon-dark-32x32.png', media: '(prefers-color-scheme: dark)' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f5f6f9' },
    { media: '(prefers-color-scheme: dark)', color: '#111827' },
  ],
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={`bg-background ${studioSans.variable} ${studioSerif.variable}`}><body className="font-sans antialiased">{children}{process.env.NODE_ENV === 'production' && <Analytics />}</body></html>
}
