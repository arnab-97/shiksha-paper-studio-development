'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { ArrowUpRight, AtSign, Copy, Link2, LockKeyhole } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { studentProfilePath } from '@/lib/student-profile-links'
import { saveProfileUsername } from './profile-actions'

export function CopyProfileLink({ path, label = 'Copy profile link', description }: { path: string; label?: string; description?: string }) {
  const [status, setStatus] = useState<'copied' | 'fallback' | ''>('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href)
      setStatus('copied')
    } catch {
      setStatus('fallback')
    }
  }
  return <div className="profile-copy-link">
    <button type="button" className="portal-button portal-button-secondary" aria-label={description} onClick={copy}><Copy size={16} aria-hidden="true" />{label}</button>
    <span className="profile-link-status" role="status">{status === 'copied' ? 'Link copied' : status === 'fallback' ? 'Select and copy the link below.' : ''}</span>
    {status === 'fallback' && <input aria-label={description ?? label} className="profile-copy-fallback" readOnly value={new URL(path, window.location.origin).href} onFocus={event => event.currentTarget.select()} />}
  </div>
}

export function ProfileUsername({ id, username }: { id: string; username: string | null }) {
  const [state, action, pending] = useActionState(saveProfileUsername, { message: '', saved: false, value: null })
  const current = (state.saved ? state.value : null) ?? username
  const path = studentProfilePath(id, current)
  return <section className="profile-card roster-profile-section" aria-labelledby="profile-link-title">
    <header className="roster-section-head">
      <span className="roster-section-icon"><Link2 size={20} aria-hidden="true" /></span>
      <div><h2 id="profile-link-title" className="font-serif">Share your profile</h2><p>Preview what classmates can see, or share a link with your school roster.</p></div>
    </header>
    <div className="profile-link-actions">
      <Link prefetch={false} className="portal-button" href={path}>Preview shared profile <ArrowUpRight size={16} aria-hidden="true" /></Link>
      <CopyProfileLink key={path} path={path} />
    </div>
    <form action={action} className="profile-username-form">
      <label htmlFor="profile-username">Custom username <span>(optional)</span></label>
      <div className="profile-username-row">
        <div className="profile-username-input"><AtSign size={17} aria-hidden="true" /><input key={state.value ?? username ?? ''} id="profile-username" name="username" defaultValue={state.value ?? username ?? ''} minLength={3} maxLength={24} required autoCapitalize="none" spellCheck={false} autoComplete="off" aria-invalid={!!state.message && !state.saved} aria-describedby="profile-username-hint" /></div>
        <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save username'}</Button>
      </div>
      <p id="profile-username-hint">3–24 letters, numbers, underscores, or hyphens. Start with a letter or number.</p>
      {state.message && <p className="profile-link-status" role={state.saved ? 'status' : 'alert'}>{state.message}</p>}
    </form>
    <p className="roster-privacy"><LockKeyhole size={15} aria-hidden="true" /> Only signed-in students on your school roster can open these links.</p>
  </section>
}
