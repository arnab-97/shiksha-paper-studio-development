import Link from 'next/link'
import { ArrowUpRight, BookOpenCheck } from 'lucide-react'
import { StudentLoginForm } from './student-login-form'
import { StudentInstallControl } from '../student-app-provider'

export const metadata = { title: 'Student sign in | shiksha.studio', description: 'Sign in to your Study Desk to take assessments, open class materials and view results.' }

export default function StudentLoginPage() {
  return (
    <main className="field-login">
      <div className="field-login-header">
        <Link href="/" className="field-brand" aria-label="Shiksha Studio home"><span className="field-logo"><BookOpenCheck size={20} aria-hidden="true" /></span><span className="field-brand-name">shiksha<span>.studio</span></span></Link>
        <Link className="field-educator-link" href="/login">Educator sign in <ArrowUpRight size={15} aria-hidden="true" /></Link>
      </div>
      <section className="field-login-card" aria-labelledby="student-signin-heading">
        <p className="field-login-label"><span /> Student portal</p>
        <h1 id="student-signin-heading">Student sign in</h1>
        <p className="field-login-intro">Use the student ID and password from your school to open your Study Desk.</p>
        <StudentLoginForm />
        <p className="field-login-note">Forgot your password? Ask your school administrator for a reset.</p>
        <div className="mt-4"><StudentInstallControl /></div>
      </section>
    </main>
  )
}
