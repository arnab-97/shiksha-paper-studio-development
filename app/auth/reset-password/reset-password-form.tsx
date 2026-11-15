'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, BookOpenCheck, ShieldCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export function ResetPasswordForm() {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [updated, setUpdated] = useState(false)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (password !== confirmation) {
      setError('The passwords do not match.')
      return
    }

    setBusy(true)
    try {
      const supabase = createClient()
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) {
        setError(updateError.code === 'weak_password'
          ? 'Choose a stronger password and try again.'
          : updateError.status === 401 || updateError.status === 403
            ? 'This reset link has expired. Request a new one and try again.'
            : 'We couldn’t update your password. Request a new reset link and try again.')
        return
      }

      setPassword('')
      setConfirmation('')
      setUpdated(true)
    } catch {
      setError('We couldn’t update your password. Request a new reset link and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login-layout">
      <section className="login-story">
        <div className="brand-lockup light-brand"><span className="brand-symbol"><BookOpenCheck size={20} /></span><span>shiksha<span className="brand-muted">.studio</span></span></div>
        <div className="story-copy">
          <span className="eyebrow light-eyebrow">SECURE ACCOUNT RECOVERY</span>
          <h1>A fresh start<br /><em>for your account.</em></h1>
          <p>Choose a new password to get back to your school workspace.</p>
        </div>
        <div className="story-foot"><span><ShieldCheck size={15} /> Your school&apos;s work stays private</span><span>Built for Indian classrooms</span></div>
        <div className="story-orb" aria-hidden="true" />
      </section>
      <section className="login-panel">
        <div className="login-card">
          <span className="eyebrow">NEW PASSWORD</span>
          {updated ? (
            <>
              <h2>Password updated</h2>
              <p className="login-intro">Your password has been changed. Sign in with your new password.</p>
              <Link className="primary-button login-submit" href="/login">Continue to sign in <ArrowRight size={17} /></Link>
            </>
          ) : (
            <>
              <h2>Choose a new password</h2>
              <p className="login-intro">Use at least 12 characters for your new password.</p>
              <form className="login-form" onSubmit={handleSubmit}>
                <label htmlFor="new-password">New password</label>
                <input id="new-password" type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} required />
                <label htmlFor="confirm-password">Confirm new password</label>
                <input id="confirm-password" type="password" autoComplete="new-password" minLength={12} maxLength={128} value={confirmation} onChange={event => setConfirmation(event.target.value)} required />
                {error && <p className="form-error" role="alert">{error}</p>}
                <button className="primary-button login-submit" type="submit" disabled={busy}>{busy ? 'Updating password…' : 'Update password'} <ArrowRight size={17} /></button>
              </form>
              <p className="login-note">If this link has expired, <Link href="/forgot-password">request a new reset link</Link>.</p>
            </>
          )}
        </div>
        <span className="login-copyright">© 2026 Shiksha Paper Studio</span>
      </section>
    </main>
  )
}
