import Link from 'next/link'
import { ArrowUpRight, BookOpenCheck, ShieldCheck } from 'lucide-react'
import { StudyDeskArt } from '../study-desk-art'

export function StudioSignInStory({ audience }: { audience: 'educator' | 'student' }) {
  const student = audience === 'student'
  return (
    <section className="login-story studio-signin-story" aria-labelledby="signin-story-heading">
      <div className="studio-signin-masthead">
        <Link href={student ? '/student/login' : '/login'} className="brand-lockup light-brand studio-wordmark">
          <span className="brand-symbol"><BookOpenCheck size={19} aria-hidden="true" /></span>
          <span>shiksha<span className="brand-muted">.studio</span></span>
        </Link>
        <a href={student ? '/login' : '/student/login'} className="studio-role-link">
          {student ? 'Educator sign in' : 'Student sign in'} <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </div>
      <div className="studio-signin-copy">
        <p className="studio-kicker">{student ? 'STUDENT PORTAL' : 'EDUCATOR WORKSPACE'}</p>
        <h1 id="signin-story-heading" className="font-serif text-balance">{student ? <>A desk of <em>your own.</em></> : <>Good teaching.<br /><em>Better papers.</em></>}</h1>
        <p>{student ? 'Open assignments, get class materials and see feedback from your teachers.' : 'Build, review and share assessments from the materials you already teach.'}</p>
      </div>
      <StudyDeskArt className="studio-signin-art" eager />
      <p className="studio-signin-foot"><ShieldCheck size={16} aria-hidden="true" /> {student ? 'Private student workspace' : 'Built for Indian classrooms'}</p>
    </section>
  )
}
