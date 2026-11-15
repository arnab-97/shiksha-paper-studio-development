import Link from 'next/link'
import { BookOpenCheck, ShieldCheck } from 'lucide-react'
import { StudentLoginForm } from './student-login-form'

export const metadata = { title: 'Student sign in | shiksha.studio', description: 'Sign in to view and take your assigned school assessments.' }

export default function StudentLoginPage() {
  return <main className="login-layout"><section className="login-story"><Link href="/" className="brand-lockup light-brand"><span className="brand-symbol"><BookOpenCheck size={18} /></span><span>shiksha<span className="brand-muted">.studio</span></span></Link><div className="story-copy"><span className="eyebrow light-eyebrow">STUDENT ASSESSMENTS</span><h1>Your work,<br />in one <em>focused place.</em></h1><p>Sign in with the credentials provided by your school to access assigned online assessments.</p></div><div className="story-foot"><span><ShieldCheck size={14} /> Private student workspace</span><span>shiksha.studio</span></div><div className="story-orb" aria-hidden="true" /></section><section className="login-panel"><div className="login-card"><span className="eyebrow">STUDENT PORTAL</span><h2>Welcome back</h2><p className="login-intro">Enter your student ID and password to continue.</p><StudentLoginForm /><p className="login-note">Your school administrator can reset your password if you need help.</p></div></section></main>
}
