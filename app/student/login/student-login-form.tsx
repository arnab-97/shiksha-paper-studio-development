'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, BookOpenCheck, LockKeyhole } from 'lucide-react'

export function StudentLoginForm() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')
    const form = new FormData(event.currentTarget)
    const response = await fetch('/api/student/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: form.get('student_id'), password: form.get('password') }) })
    const data = await response.json().catch(() => ({}))
    setPending(false)
    if (!response.ok) { setError(data.error ?? 'Sign-in could not be completed.'); return }
    router.replace('/student/assessments')
    router.refresh()
  }

  return <form className="login-form" onSubmit={submit}>
    <label htmlFor="student_id">Student ID</label><input id="student_id" name="student_id" autoComplete="username" required minLength={2} maxLength={40} />
    <label htmlFor="student_password">Password</label><input id="student_password" name="password" type="password" autoComplete="current-password" required maxLength={256} />
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="primary-button login-submit" disabled={pending} type="submit"><LockKeyhole size={15} />{pending ? 'Signing in…' : 'Sign in'} <ArrowRight size={15} /></button>
  </form>
}
