'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import { StudioSignInStory } from './studio-sign-in-story'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const supabase = createClient()
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
    if (authError) {
      setError(authError.status === 429 ? 'Too many attempts. Please wait a few minutes and try again.' : 'We couldn’t sign you in with those credentials.')
      setBusy(false)
      return
    }
    router.replace('/')
    router.refresh()
  }

  return (
    <main className="login-layout studio-auth">
      <StudioSignInStory audience="educator" />
      <section className="login-panel" aria-labelledby="educator-signin-heading">
        <div className="login-card">
          <p className="studio-kicker">SCHOOL ACCOUNT</p>
          <h2 id="educator-signin-heading" className="font-serif">Educator sign in</h2>
          <p className="login-intro">Sign in to your school workspace.</p>
          <form className="login-form" onSubmit={handleSubmit}>
            <label htmlFor="email">School email</label>
            <input id="email" type="email" autoComplete="username" placeholder="you@school.edu.in" value={email} onChange={event => setEmail(event.target.value)} required />
            <div className="password-label"><label htmlFor="password">Password</label><Link href="/forgot-password" className="password-help-link">Forgot password?</Link></div>
            <div className="password-wrap"><input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={event => setPassword(event.target.value)} required /><button type="button" className="password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="primary-button login-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={17} /></button>
          </form>
          <p className="login-note">Account access is managed by your school.</p>
          <p className="login-note">Need to set up an admin account? <Link href="/admin/setup">Set admin password</Link></p>
        </div>
        <span className="login-copyright">© 2026 Shiksha Paper Studio</span>
      </section>
    </main>
  )
}
