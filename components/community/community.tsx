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
import { MemberAvatar } from './avatar'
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
    setMessage(result.status === 'published'
      ? `${label} approved and published.`
      : result.status === 'checking'
        ? `${label} submitted. AI is checking it now.`
        : `${label} is private. Check My activity for its current status.`)
  }

  return <div className="study-circle">
    <header className="sc-hero">
      <div className="sc-hero-copy">
        <p className="sc-hero-kicker"><MessagesSquare size={17} aria-hidden="true" /> Student &amp; teacher community</p>
        <h1>{communityName}</h1>
        <p>Ask a question, swap study tips, or help someone understand a topic.</p>
      </div>
      <div className="sc-posting">
        <MemberAvatar member={member} size="sm" />
        <span className="sc-posting-copy">Posting as <bdi>{communityDisplayName(member)}</bdi></span>
        <span className="sc-role">{member.role === 'teacher' ? 'Teacher' : 'Student'}</span>
      </div>
    </header>
    <nav aria-label={communityName} className="sc-tabs">
      {nav.map(({ name, view: tab, icon: Icon }) => <Link
        key={tab}
        href={tab === 'feed' ? base : `${base}?view=${tab}`}
        onClick={() => setMessage('')}
        aria-current={active === tab ? 'page' : undefined}
        className={cn('sc-tab')}
      ><Icon size={16} aria-hidden="true" />{name}</Link>)}
    </nav>
    <div role="status" className={message ? 'sc-toast' : 'sr-only'}>{message}</div>
    {active === 'feed' && <Discussion key={thread ?? 'feed'} member={member} thread={thread} retryAt={retryAt} onSubmitted={submitted} />}
    {active === 'mine' && <Submissions member={member} retryAt={retryAt} onSubmitted={submitted} />}
    {active === 'inbox' && <CommunityInbox member={member} />}
    {active === 'queue' && <TeacherReviewQueue member={member} />}
    {(active === 'reports' || active === 'safeguarding') && <CommunityModeration key={active} member={member} scope={active} />}
  </div>
}
