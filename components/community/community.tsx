'use client'

import { useState } from 'react'
import Link from 'next/link'
import { MessagesSquare } from 'lucide-react'
import type { Member } from '@/lib/community/types'
import { CommunityInbox } from './notices'
import { CommunityModeration } from './moderation'
import { Discussion } from './discussion'
import { Submissions } from './submissions'
import { communityPath } from './request'

export function StudyCommunity({ member, thread, view }: { member: Member; thread?: string; view?: string }) {
  const [retryAt, setRetryAt] = useState(member.retryAt)
  const [message, setMessage] = useState('')
  const nav = [
    { name: 'Discussions', view: 'feed' }, { name: 'My submissions', view: 'mine' },
    ...(member.role === 'teacher' ? [{ name: 'Inbox', view: 'inbox' }] : []),
    ...(member.moderator ? [{ name: 'Teacher review', view: 'queue' }, { name: 'Reports', view: 'reports' }] : []),
    ...(member.safeguarding ? [{ name: 'Safeguarding', view: 'safeguarding' }] : []),
  ]
  const active = thread ? 'feed' : nav.find(link => link.view === view)?.view ?? 'feed'
  const base = communityPath(member.role)
  function submitted(value: string) { setRetryAt(value); setMessage('Submission received. Check My submissions for private updates.') }

  return <div className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-5">
    <header className="flex flex-col gap-3 rounded-2xl border border-border bg-muted px-5 py-6 text-foreground sm:px-7">
      <p className="flex items-center gap-2 text-sm font-semibold text-muted-foreground"><MessagesSquare size={18} aria-hidden="true" /> Study community</p>
      <h1 className="font-serif text-balance text-3xl font-semibold sm:text-4xl">Learn together.</h1>
      <p className="max-w-xl text-pretty text-sm leading-relaxed text-muted-foreground">Ask a schoolwork question, share a study tip, or help someone understand a topic. Everyone posts under a community alias.</p>
      <p className="text-sm font-medium">Your alias: {member.alias}</p>
    </header>
    <nav aria-label="Community" className="flex flex-wrap gap-1 rounded-xl border border-border bg-background p-1">
      {nav.map(link => <Link key={link.view} href={link.view === 'feed' ? base : `${base}?view=${link.view}`} aria-current={active === link.view ? 'page' : undefined} className={active === link.view ? 'rounded-lg bg-secondary px-3 py-2 text-sm font-semibold text-secondary-foreground' : 'rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground'}>{link.name}</Link>)}
    </nav>
    {message && <p role="status" className="rounded-lg border border-border bg-accent px-4 py-3 text-sm text-accent-foreground">{message} <Link className="underline underline-offset-4" href={`${base}?view=mine`}>Open My submissions</Link></p>}
    {active === 'feed' && <Discussion key={thread ?? 'feed'} member={member} thread={thread} retryAt={retryAt} onSubmitted={submitted} />}
    {active === 'mine' && <Submissions member={member} retryAt={retryAt} onSubmitted={submitted} />}
    {active === 'inbox' && <CommunityInbox member={member} />}
    {(active === 'queue' || active === 'reports' || active === 'safeguarding') && <CommunityModeration key={active} member={member} scope={active} />}
  </div>
}
