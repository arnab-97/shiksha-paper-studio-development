'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, BookOpenCheck, ShieldCheck } from 'lucide-react'

export function AdminSetupForm() {
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [created, setCreated] = useState(false)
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
      const response = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      })
      const result = await response.json().catch(() => null) as { error?: string; created?: boolean } | null
      if (!response.ok) {
        setError(result?.error ?? 'Admin setup failed. Please try again.')
        return
      }
      setToken('')
      setPassword('')
      setConfirmation('')
      setCreated(true)
    } catch {
      setError('Could not reach the setup service. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login-layout">
      <section className="login-story">
        <div className="brand-lockup light-brand"><span className="brand-symbol"><BookOpenCheck size={20} /></span><span>shiksha<span className="brand-muted">.studio</span></span></div>
        <div className="story-copy">
          <span className="eyebrow light-eyebrow">SECURE FIRST-TIME ACCESS</span>
          <h1>One school.<br /><em>One trusted admin.</em></h1>
          <p>Create the initial administrator account for your school workspace. Public registration stays disabled.</p>
        </div>
        <div className="story-foot"><span><ShieldCheck size={15} /> Protected setup</span><span>shiksha.studio</span></div>
        <div className="story-orb" aria-hidden="true" />
      </section>
      <section className="login-panel">
        <div className="login-card">
          <span className="eyebrow">ADMINISTRATOR SETUP</span>
          {created ? (
            <>
              <h2>Account created</h2>
              <p className="login-intro">Your administrator sign-in is ready. The setup token and password are not stored by this page.</p>
              <Link className="primary-button login-submit" href="/login">Continue to sign in <ArrowRight size={17} /></Link>
            </>
          ) : (
            <>
              <h2>Create your admin access</h2>
              <p className="login-intro">This creates the first administrator for <strong>arnabmanna203@gmail.com</strong>. Choose a new password; do not reuse the one shared in chat.</p>
              <form className="login-form" onSubmit={handleSubmit}>
                <label htmlFor="bootstrap-token">One-time setup token</label>
                <input id="bootstrap-token" type="password" autoComplete="off" value={token} onChange={event => setToken(event.target.value)} required />
                <label htmlFor="admin-password">New password</label>
                <input id="admin-password" type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} required />
                <label htmlFor="admin-password-confirm">Confirm new password</label>
                <input id="admin-password-confirm" type="password" autoComplete="new-password" minLength={12} maxLength={128} value={confirmation} onChange={event => setConfirmation(event.target.value)} required />
                {error && <p className="form-error" role="alert">{error}</p>}
                <button className="primary-button login-submit" type="submit" disabled={busy}>{busy ? 'Creating account…' : 'Create admin account'} <ArrowRight size={17} /></button>
              </form>
              <p className="login-note">After setup, remove <code>ADMIN_BOOTSTRAP_SECRET</code> from the project environment. <Link href="/login">Back to sign in</Link></p>
            </>
          )}
        </div>
        <span className="login-copyright">© 2026 Shiksha Paper Studio</span>
      </section>
    </main>
  )
}
