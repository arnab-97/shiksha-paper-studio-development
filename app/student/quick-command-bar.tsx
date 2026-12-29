'use client'

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ArrowUpRight, BookOpen, ChartNoAxesColumnIncreasing, Command, FolderOpen, Keyboard, Medal, MessagesSquare, NotebookPen, Search, Trophy, UserRound } from 'lucide-react'
import { STUDENT_COMMAND_EVENT } from './persistent-navigation'

const destinations = [
  { label: 'Study Desk', href: '/student/assessments', icon: NotebookPen },
  { label: 'My Results', href: '/student/results', icon: ChartNoAxesColumnIncreasing },
  { label: 'Shared Resources', href: '/student/resources', icon: FolderOpen },
  { label: 'Study Circle', href: '/student/community', icon: MessagesSquare },
  { label: 'Classmates Leaderboard', href: '/student/classmates', icon: Trophy },
  { label: 'My Badges', href: '/student/profile?tab=badges#profile-workspace', icon: Medal },
  { label: 'Storybook Studio', href: '/student/storybooks', icon: BookOpen },
  { label: 'Typing Practice', href: '/student/typing', icon: Keyboard },
  { label: 'My Profile', href: '/student/profile', icon: UserRound },
]

export function QuickCommandBar() {
  const pathname = usePathname()
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const [query, setQuery] = useState('')
  const isPortalRoute = pathname !== '/student/login' && !pathname.startsWith('/student/assessments/')

  const close = useCallback(() => {
    dialog.current?.close()
    setQuery('')
  }, [])

  useEffect(() => {
    if (!isPortalRoute) return
    const open = () => {
      if (!dialog.current?.open) dialog.current?.showModal()
      window.setTimeout(() => input.current?.focus({ preventScroll: true }), 0)
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        open()
      }
    }
    window.addEventListener(STUDENT_COMMAND_EVENT, open)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener(STUDENT_COMMAND_EVENT, open)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isPortalRoute])

  if (!isPortalRoute) return null

  const normalized = query.trim().toLocaleLowerCase()
  const matches = destinations.filter(item => item.label.toLocaleLowerCase().includes(normalized))
  const chooseSearch = (scope: 'assessments' | 'resources') => {
    const target = `/student/${scope}?q=${encodeURIComponent(query.trim())}`
    close()
    router.push(target)
  }
  const askBuddy = () => {
    close()
    router.push('/student/assessments#pip-chat')
  }
  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return
    event.preventDefault()
    const first = dialog.current?.querySelector<HTMLElement>('[data-command-destination]')
    if (first) first.click()
    else if (query.trim()) chooseSearch('resources')
  }

  return <dialog ref={dialog} className="student-command-dialog" aria-label="Quick command bar" onClick={event => {
    if (event.target === event.currentTarget) close()
  }} onClose={() => setQuery('')}>
    <div className="student-command-surface" data-lenis-prevent>
      <label className="student-command-input" htmlFor={inputId}>
        <Search size={19} aria-hidden="true" />
        <input ref={input} id={inputId} value={query} onChange={event => setQuery(event.target.value)} onKeyDown={handleInputKeyDown} placeholder="Jump to a space or search…" autoComplete="off" />
        <kbd>Esc</kbd>
      </label>
      <div className="student-command-results" aria-label="Quick actions">
        {matches.length > 0 && <ul>{matches.map(({ label, href, icon: Icon }) => <li key={label}><Link data-command-destination href={href} onClick={close}><Icon size={17} aria-hidden="true" /><span>{label}</span><ArrowUpRight size={15} aria-hidden="true" /></Link></li>)}</ul>}
        {normalized && <div className="student-command-searches">
          <button type="button" onClick={() => chooseSearch('assessments')}><NotebookPen size={16} aria-hidden="true" /> Search assessments for “{query.trim()}”</button>
          <button type="button" onClick={() => chooseSearch('resources')}><FolderOpen size={16} aria-hidden="true" /> Search resources for “{query.trim()}”</button>
        </div>}
        <button type="button" className="student-command-buddy" onClick={askBuddy}><MessagesSquare size={17} aria-hidden="true" /><span>Ask Buddy Chat</span><span className="student-command-hint"><Command size={13} aria-hidden="true" /> Study help</span></button>
      </div>
      <p className="student-command-footer"><span>Navigate with your keyboard</span><span><kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd></span></p>
    </div>
  </dialog>
}
