import Link from 'next/link'
import { MessagesSquare } from 'lucide-react'
import type { Role } from '@/lib/community/types'

const messages = {
  closed: { title: 'Community isn’t open yet', detail: 'This space is for schoolwork questions, study tips, and class discussions. You’ll be able to join once your school opens it.' },
  ineligible: { title: 'Community access isn’t enabled for your account', detail: 'Ask your school administrator if you think you should have access.' },
  unavailable: { title: 'Community is temporarily unavailable', detail: 'Try again later. You can keep using the rest of your portal in the meantime.' },
}

export function CommunityAvailability({ status, role }: { status: keyof typeof messages; role: Role }) {
  const message = messages[status]
  return <section aria-labelledby="community-title" className="flex max-w-lg flex-col items-start gap-4 rounded-2xl border border-border bg-card p-5 text-card-foreground sm:p-8">
    <span className="grid size-11 place-items-center rounded-xl bg-muted text-foreground"><MessagesSquare size={22} aria-hidden="true" /></span>
    <p className="text-sm font-semibold text-muted-foreground">Study Community</p>
    <h1 id="community-title" className="text-balance text-2xl font-semibold tracking-tight">{message.title}</h1>
    <p className="text-pretty leading-relaxed text-muted-foreground">{message.detail}</p>
    <Link className="inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4" href={role === 'student' ? '/student/assessments' : '/'}>
      {role === 'student' ? 'Back to Study Desk' : 'Back to workspace'}
    </Link>
  </section>
}
