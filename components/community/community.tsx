'use client'

import { useActionState, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSWRConfig } from 'swr'
import { Bell, ClipboardCheck, Flag, MessageCircle, MessagesSquare, NotebookPen, ShieldCheck } from 'lucide-react'
import { communityDisplayName, communityName, type Member, type OnSubmitted } from '@/lib/community/types'
import { CommunityInbox } from './notices'
import { CommunityModeration, TeacherReviewQueue } from './moderation'
import { Discussion } from './discussion'
import { Submissions } from './submissions'
import { MemberAvatar } from './avatar'
import { communityPath } from './request'

type NameState = { message: string; saved: boolean }
type SaveTeacherName = (previous: NameState, data: FormData) => Promise<NameState>

function TeacherNameForm({ member, save }: { member: Member; save: SaveTeacherName }) {
  const [state, action, pending] = useActionState(save, { message: '', saved: false })
  const { mutate } = useSWRConfig()
  useEffect(() => {
    if (state.saved) void mutate(key => Array.isArray(key) && key[0] === member.cacheKey)
  }, [member.cacheKey, mutate, state])

  return <details className="sc-details sc-name-settings">
    <summary>{member.displayName ? 'Edit display name' : 'Set your teacher name'}</summary>
    <form action={action} className="sc-details-body">
      <label className="sc-field">
        <span>Teacher display name</span>
        <input className="sc-input" name="displayName" defaultValue={member.displayName ?? ''} maxLength={120} autoComplete="name" required />
      </label>
      <p className="sc-muted">Signed-in members see this name on your posts and replies, not your login username.</p>
      <button type="submit" className="sc-btn sc-btn-outline" disabled={pending}>{pending ? 'Saving…' : 'Save display name'}</button>
      {state.message && <p role={state.saved ? 'status' : 'alert'} className={state.saved ? 'sc-muted' : 'sc-error'}>{state.message}</p>}
    </form>
  </details>
}

export function StudyCommunity({ member, thread, view, saveTeacherName }: { member: Member; thread?: string; view?: string; saveTeacherName?: SaveTeacherName }) {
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
        <h1>{member.role === 'student' ? <>Study <em>Circle.</em></> : communityName}</h1>
        <p>Ask a question, swap study tips, or help someone understand a topic.</p>
      </div>
      <div className="sc-posting-group">
        <div className="sc-posting">
          <MemberAvatar member={member} size="sm" />
          <span className="sc-posting-copy">Posting as {member.profileId ? <Link className="sc-profile-author" href="/student/profile"><bdi>{communityDisplayName(member)}</bdi></Link> : <bdi>{communityDisplayName(member)}</bdi>}</span>
          <span className="sc-role">{member.role === 'teacher' ? 'Teacher' : 'Student'}</span>
        </div>
        {member.role === 'teacher' && saveTeacherName && <TeacherNameForm member={member} save={saveTeacherName} />}
      </div>
    </header>
    <nav aria-label={communityName} className="sc-tabs">
      {nav.map(({ name, view: tab, icon: Icon }) => <Link
        key={tab}
        href={tab === 'feed' ? base : `${base}?view=${tab}`}
        onClick={() => setMessage('')}
        aria-current={active === tab ? 'page' : undefined}
        className="sc-tab"
      ><Icon size={16} aria-hidden="true" />{name}</Link>)}
    </nav>
    <div role="status" className={message ? 'sc-toast' : 'sr-only'}>{message}</div>
    {active === 'feed' && <div className={member.role === 'student' && !thread ? 'studio-community-grid' : undefined}>
      <Discussion key={thread ?? 'feed'} member={member} thread={thread} retryAt={retryAt} onSubmitted={submitted} />
      {member.role === 'student' && !thread && <aside className="studio-community-rail" aria-label="Study Circle guidance">
        <section className="studio-panel"><ShieldCheck size={19} aria-hidden="true" /><h2>Good study company</h2><p>Stay on schoolwork, be kind, and explain your thinking. Keep private details out of posts. If a post breaks the rules, report it.</p></section>
        <section className="studio-panel"><MessagesSquare size={19} aria-hidden="true" /><h2>What to share</h2><ul><li>Questions</li><li>Study tips</li><li>Ideas</li></ul></section>
      </aside>}
    </div>}
    {active === 'mine' && <Submissions member={member} retryAt={retryAt} onSubmitted={submitted} />}
    {active === 'inbox' && <CommunityInbox member={member} />}
    {active === 'queue' && <TeacherReviewQueue member={member} />}
    {(active === 'reports' || active === 'safeguarding') && <CommunityModeration key={active} member={member} scope={active} />}
  </div>
}
