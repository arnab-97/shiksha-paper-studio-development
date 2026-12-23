'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Bell, ClipboardCheck, Flag, MessageCircle, MessagesSquare, NotebookPen, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { communityDisplayName, communityName, type Member, type OnSubmitted } from '@/lib/community/types'
import { CommunityInbox } from './notices'
import { CommunityModeration, TeacherReviewQueue } from './moderation'
import { Discussion } from './discussion'
import { Submissions } from './submissions'
import { communityPath } from './request'

export function StudyCommunity({ member, thread, view }: { member: Member; thread?: string; view?: string }) {
  const [retryAt, setRetryAt] = useState(member.retryAt)
  const [message, setMessage] = useState('')
  const nav = [
    { name: 'Discussions', view: 'feed', icon: MessageCircle },
    { name: 'My activity', view: 'mine', icon: NotebookPen },
    ...(member.role === 'teacher' ? [{ name: 'Inbox', view: 'inbox', icon: Bell }] : []),
    ...(member.moderator ? [{ name: 'Review queue', view: 'queue', icon: ClipboardCheck }, { name: 'Reports', view: 'reports', icon: Flag }] : []),
    ...(member.safeguarding ? [{ name: 'Safeguarding', view: 'safeguarding', icon: ShieldCheck }] : []),
  ]
  const active = thread ? 'feed' : nav.find(link => link.view === view)?.view ?? 'feed'
  const base = communityPath(member.role)
  const submitted: OnSubmitted = (result, label) => {
    setRetryAt(result.retryAt)
    setMessage(result.status === 'published' ? `${label} published.` : result.status === 'checking'
      ? `${label} submitted for AI review. Check My activity for updates.`
      : `${label} is private. Check My activity for its current status.`)
  }

  return <div className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-4 sm:gap-6">
    <header className="flex flex-col gap-4 rounded-2xl border border-primary/25 bg-accent px-4 py-5 text-accent-foreground sm:flex-row sm:items-end sm:justify-between sm:gap-6 sm:p-8">
      <div className="flex min-w-0 flex-col gap-2">
        <span className="inline-flex items-center gap-2 text-sm font-semibold"><MessagesSquare size={18} aria-hidden="true" /> Student &amp; teacher community</span>
        <h1 className="text-balance font-serif text-4xl font-semibold tracking-tight sm:text-6xl">{communityName}</h1>
        <p className="max-w-md text-pretty text-base leading-relaxed">Ask a question, swap study tips, or help someone understand a topic.</p>
      </div>
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-lg border border-primary/20 bg-background px-3 py-2 text-sm text-foreground sm:max-w-56">
        <p className="min-w-0 wrap-break-word text-muted-foreground">Posting as <bdi className="font-semibold text-foreground">{communityDisplayName(member)}</bdi></p>
        <span className="font-medium">{member.role === 'teacher' ? 'Teacher' : 'Student'}</span>
      </div>
    </header>
    <nav aria-label={communityName} className="flex flex-wrap gap-1 border-b border-border pb-2">
      {nav.map(({ name, view: tab, icon: Icon }) => <Link key={tab} href={tab === 'feed' ? base : `${base}?view=${tab}`} onClick={() => setMessage('')} aria-current={active === tab ? 'page' : undefined} className={cn('inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring sm:px-3', active === tab ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}><Icon size={16} aria-hidden="true" />{name}</Link>)}
    </nav>
    <div role="status" className={message ? 'rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground' : 'sr-only'}>{message}</div>
    {active === 'feed' && <Discussion key={thread ?? 'feed'} member={member} thread={thread} retryAt={retryAt} onSubmitted={submitted} />}
    {active === 'mine' && <Submissions member={member} retryAt={retryAt} onSubmitted={submitted} />}
    {active === 'inbox' && <CommunityInbox member={member} />}
    {active === 'queue' && <TeacherReviewQueue member={member} />}
    {(active === 'reports' || active === 'safeguarding') && <CommunityModeration key={active} member={member} scope={active} />}
  </div>
}
