'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { ArrowRight, BookOpenCheck, Eye, EyeOff, ShieldCheck } from 'lucide-react'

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
    <main className="login-layout">
      <section className="login-story">
        <div className="brand-lockup light-brand"><span className="brand-symbol"><BookOpenCheck size={20} /></span><span>shiksha<span className="brand-muted">.studio</span></span></div>
        <div className="story-copy">
          <span className="eyebrow light-eyebrow">THE EDUCATOR WORKSPACE</span>
          <h1>Thoughtful assessments.<br /><em>Without the busywork.</em></h1>
          <p>Build review-ready exams from the curriculum you trust.</p>
        </div>
        <div className="story-preview" aria-label="Designed for educators">
          <div><span><BookOpenCheck size={16} /></span><span><strong>Curriculum first</strong><small>Built from your materials</small></span></div>
          <div><span><ShieldCheck size={16} /></span><span><strong>Teacher approved</strong><small>Review before sharing</small></span></div>
        </div>
        <div className="story-foot"><span><ShieldCheck size={15} /> Your school&apos;s work stays private</span><span>Built for Indian classrooms</span></div>
        <div className="story-orb" aria-hidden="true" />
      </section>
      <section className="login-panel">
        <div className="login-card">
          <div className="mobile-brand brand-lockup"><span className="brand-symbol"><BookOpenCheck size={18} /></span><span>shiksha<span className="brand-muted">.studio</span></span></div>
          <span className="eyebrow">EDUCATOR ACCESS</span>
          <h2>Welcome back</h2>
          <p className="login-intro">Sign in to your school workspace.</p>
          <form className="login-form" onSubmit={handleSubmit}>
            <label htmlFor="email">School email</label>
            <input id="email" type="email" autoComplete="username" placeholder="you@school.edu.in" value={email} onChange={event => setEmail(event.target.value)} required />
            <div className="password-label"><label htmlFor="password">Password</label><Link href="/forgot-password" className="password-help-link">Forgot password?</Link></div>
            <div className="password-wrap"><input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={event => setPassword(event.target.value)} required /><button type="button" className="password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="primary-button login-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={17} /></button>
          </form>
          <p className="login-note">Access is managed by your school. Public registration is disabled.</p><p className="login-note">Admin password setup or recovery? <Link href="/admin/setup">Set admin password</Link></p><p className="login-note">A student? <Link href="/student/login">Sign in to the student portal</Link></p>
        </div>
        <span className="login-copyright">© 2026 Shiksha Paper Studio</span>
      </section>
    </main>
  )
}
