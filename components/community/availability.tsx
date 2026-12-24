import Link from 'next/link'
import { ArrowLeft, MessagesSquare } from 'lucide-react'
import type { Role } from '@/lib/community/types'

const messages = {
  closed: { title: 'Community isn’t open yet', detail: 'This space is for schoolwork questions, study tips, and class discussions. You’ll be able to join once your school opens it.' },
  ineligible: { title: 'Community access isn’t enabled for your account', detail: 'Ask your school administrator if you think you should have access.' },
  unavailable: { title: 'Community is temporarily unavailable', detail: 'Try again later. You can keep using the rest of your portal in the meantime.' },
}

export function CommunityAvailability({ status, role }: { status: keyof typeof messages; role: Role }) {
  const message = messages[status]
  return <div className="study-circle">
    <section aria-labelledby="community-title" className="sc-card" style={{ maxWidth: 560 }}>
      <span className="sc-empty-icon"><MessagesSquare size={22} aria-hidden="true" /></span>
      <p className="sc-hero-kicker">Study Circle</p>
      <h1 id="community-title" className="sc-post-title">{message.title}</h1>
      <p className="sc-muted">{message.detail}</p>
      <Link className="sc-btn sc-btn-outline" href={role === 'student' ? '/student/assessments' : '/'}>
        <ArrowLeft size={16} aria-hidden="true" />
        {role === 'student' ? 'Back to Study Desk' : 'Back to workspace'}
      </Link>
    </section>
  </div>
}
