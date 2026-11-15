'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, BookOpenCheck, ShieldCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')

    try {
      const appOrigin = new URL(window.location.origin)
      const isLocalPreview = appOrigin.hostname === 'localhost' || appOrigin.hostname === '127.0.0.1'
      const redirectTo = new URL(
        isLocalPreview && process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL
          ? process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL
          : new URL('/auth/callback', appOrigin).toString(),
      )
      redirectTo.searchParams.set('next', '/auth/reset-password')

      const supabase = createClient()
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: redirectTo.toString(),
      })

      if (resetError) {
        setError(resetError.status === 429
          ? 'Too many reset requests. Please wait a few minutes and try again.'
          : 'We couldn’t send a reset email. Check the address and try again, or contact your school administrator.')
        return
      }

      setSent(true)
    } catch {
      setError('We couldn’t send a reset email right now. Please try again.')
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
          <h1>Back to your<br /><em>school workspace.</em></h1>
          <p>We’ll send a secure link to the email address associated with your educator account.</p>
        </div>
        <div className="story-foot"><span><ShieldCheck size={15} /> Your school&apos;s work stays private</span><span>Built for Indian classrooms</span></div>
        <div className="story-orb" aria-hidden="true" />
      </section>
      <section className="login-panel">
        <div className="login-card">
          <span className="eyebrow">PASSWORD RECOVERY</span>
          {sent ? (
            <>
              <h2>Check your inbox</h2>
              <p className="login-intro">If an account exists for that email, a password reset link is on its way. The link may take a few minutes to arrive.</p>
              <Link className="primary-button login-submit" href="/login">Back to sign in <ArrowRight size={17} /></Link>
            </>
          ) : (
            <>
              <h2>Reset your password</h2>
              <p className="login-intro">Enter your school email and we&apos;ll send a secure reset link.</p>
              <form className="login-form" onSubmit={handleSubmit}>
                <label htmlFor="recovery-email">School email</label>
                <input id="recovery-email" type="email" autoComplete="email" placeholder="you@school.edu.in" value={email} onChange={event => setEmail(event.target.value)} required />
                {error && <p className="form-error" role="alert">{error}</p>}
                <button className="primary-button login-submit" type="submit" disabled={busy}>{busy ? 'Sending reset link…' : 'Send reset link'} <ArrowRight size={17} /></button>
              </form>
              <p className="login-note"><Link href="/login">Back to sign in</Link></p>
            </>
          )}
        </div>
        <span className="login-copyright">© 2026 Shiksha Paper Studio</span>
      </section>
    </main>
  )
}
