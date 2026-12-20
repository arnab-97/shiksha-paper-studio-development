'use client'

import Link, { type LinkProps } from 'next/link'
import { BookOpenCheck } from 'lucide-react'
import type { ReactNode } from 'react'

export function StorybookFocus({ children, mode, onBack }: { children: ReactNode; mode: 'Writing Studio' | 'Reading room'; onBack?: LinkProps['onNavigate'] }) {
  return <>
    <header className="field-story-header">
      <a href="#student-main" className="portal-skip-link portal-button">Skip to content</a>
      <Link href="/student/storybooks" onNavigate={onBack} className="field-brand"><span className="field-logo"><BookOpenCheck size={19} aria-hidden="true" /></span><span>Storybook Studio</span></Link>
      <span className="field-story-mode">{mode}</span>
    </header>
    <main className="portal-container story-container" id="student-main" tabIndex={-1}>{children}</main>
  </>
}
