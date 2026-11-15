'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, BookOpenCheck, ShieldCheck } from 'lucide-react'

export function AdminSetupForm() {
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [completed, setCompleted] = useState<'created' | 'updated' | null>(null)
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
      const result = await response.json().catch(() => null) as { error?: string; created?: boolean; updated?: boolean } | null
      if (!response.ok) {
        setError(result?.error ?? 'Admin setup failed. Please try again.')
        return
      }
      setToken('')
      setPassword('')
      setConfirmation('')
      setCompleted(result?.updated ? 'updated' : 'created')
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
          <span className="eyebrow light-eyebrow">SECURE ADMIN ACCESS</span>
          <h1>One school.<br /><em>One trusted admin.</em></h1>
          <p>Set or reset the password for your school administrator. Public registration stays disabled.</p>
        </div>
        <div className="story-foot"><span><ShieldCheck size={15} /> Protected setup</span><span>shiksha.studio</span></div>
        <div className="story-orb" aria-hidden="true" />
      </section>
      <section className="login-panel">
        <div className="login-card">
          <span className="eyebrow">ADMINISTRATOR SETUP</span>
          {completed ? (
            <>
              <h2>{completed === 'updated' ? 'Admin password updated' : 'Admin account created'}</h2>
              <p className="login-intro">Sign in as <strong>arnabmanna203@gmail.com</strong> using the password you just set. The setup token and password are not stored by this page.</p>
              <Link className="primary-button login-submit" href="/login">Continue to sign in <ArrowRight size={17} /></Link>
            </>
          ) : (
            <>
              <h2>Set your admin password</h2>
              <p className="login-intro">Administrator email: <strong>arnabmanna203@gmail.com</strong>. This creates the account if it is new, or replaces its password if it already exists. No reset email is required.</p>
              <form className="login-form" onSubmit={handleSubmit}>
                <label htmlFor="bootstrap-token">Setup token</label>
                <input id="bootstrap-token" type="password" autoComplete="off" value={token} onChange={event => setToken(event.target.value)} required />
                <p className="login-note">Use ADMIN_BOOTSTRAP_SECRET from your project variables. If only ADMIN_BOOTSTRAP_TOKEN is configured, use that value.</p>
                <label htmlFor="admin-password">New password</label>
                <input id="admin-password" type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} required />
                <label htmlFor="admin-password-confirm">Confirm new password</label>
                <input id="admin-password-confirm" type="password" autoComplete="new-password" minLength={12} maxLength={128} value={confirmation} onChange={event => setConfirmation(event.target.value)} required />
                {error && <p className="form-error" role="alert">{error}</p>}
                <button className="primary-button login-submit" type="submit" disabled={busy}>{busy ? 'Saving password…' : 'Set admin password'} <ArrowRight size={17} /></button>
              </form>
              <p className="login-note">Keep the setup token private. Removing or rotating it disables this recovery path until the token is restored. <Link href="/login">Back to sign in</Link></p>
            </>
          )}
        </div>
        <span className="login-copyright">© 2026 Shiksha Paper Studio</span>
      </section>
    </main>
  )
}
