import { StudioSignInStory } from '../../login/studio-sign-in-story'
import { StudentLoginForm } from './student-login-form'

export const metadata = { title: 'Student sign in | shiksha.studio', description: 'Sign in to view and take your assigned school assessments.' }

export default function StudentLoginPage() {
  return (
    <main className="login-layout studio-auth">
      <StudioSignInStory audience="student" />
      <section className="login-panel" aria-labelledby="student-signin-heading">
        <div className="login-card">
          <p className="studio-kicker">STUDENT ACCOUNT</p>
          <h2 id="student-signin-heading" className="font-serif">Student sign in</h2>
          <p className="login-intro">Use the student ID and password from your school.</p>
          <StudentLoginForm />
          <p className="login-note">Forgot your password? Ask your school administrator for a reset.</p>
        </div>
      </section>
    </main>
  )
}
