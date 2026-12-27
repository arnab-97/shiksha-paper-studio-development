'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, LockKeyhole } from 'lucide-react'

export function StudentLoginForm({ destination }: { destination: string }) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')
    const form = new FormData(event.currentTarget)
    try {
      const response = await fetch('/api/student/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: form.get('student_id'), password: form.get('password') }) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) { setError(typeof data.error === 'string' ? data.error : 'Sign-in could not be completed.'); return }
      router.replace(destination)
      router.refresh()
    } catch {
      setError('Check your connection and try signing in again.')
    } finally {
      setPending(false)
    }
  }

  return <form className="field-login-form" method="post" onSubmit={submit}>
    <label htmlFor="student_id">Student ID<input id="student_id" name="student_id" autoComplete="username" required minLength={2} maxLength={40} /></label>
    <label htmlFor="student_password">Password<input id="student_password" name="password" type="password" autoComplete="current-password" required maxLength={256} /></label>
    {error && <p className="field-login-error" role="alert">{error}</p>}
    <button className="portal-button" disabled={pending} type="submit"><LockKeyhole size={16} aria-hidden="true" />{pending ? 'Signing in…' : 'Sign in'} <ArrowRight size={16} aria-hidden="true" /></button>
  </form>
}
