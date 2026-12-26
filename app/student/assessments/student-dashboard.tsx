import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, ArrowUpRight, BookOpen, CalendarDays, Check, ClipboardList, Keyboard, TreePine, Zap } from 'lucide-react'
import { LazyCharacterSays } from '../lazy-character'
import { christmasSeasonLabel, isChristmasSeason } from '../christmas-season'
import { StudentPortalHeader } from '../student-portal-header'
import { ChristmasDeskArt } from './christmas-desk-art'
import { ReadyAssessmentLink, StudentAssessmentList, type Assessment } from './student-assessment-list'
import { StudyDeskToday, type DeskFact, type DeskRewards, type DeskSprint } from './study-desk-today'
import { StudentRewardCelebration } from '../reward-celebration'

const schoolDate = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })
const schoolDay = new Intl.DateTimeFormat('sv-SE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Kolkata' })

const studyTools = [
  { label: 'Daily Sprint', description: '10 MCQs, fresh every day', href: '/student/sprint', icon: Zap },
  { label: 'Storybook Studio', description: 'Write and illustrate a book', href: '/student/storybooks', icon: BookOpen },
  { label: 'Typing Practice', description: 'Build speed and accuracy', href: '/student/typing', icon: Keyboard },
]

export function StudentDashboard({ studentId, studentName, assessments, date, rewards, dailyFact, sprint }: { studentId: string; studentName: string; assessments: Assessment[]; date: Date; rewards: DeskRewards; dailyFact: DeskFact; sprint: DeskSprint }) {
  const firstName = studentName.trim().split(/\s+/)[0]
  const resume = assessments.find(assessment => assessment.attempt?.status === 'in_progress')
  const ready = assessments.find(assessment => !assessment.attempt && !assessment.missed)
  const next = resume ?? ready
  const christmas = isChristmasSeason(date)
  return (
    <div className="portal-page field-desk font-sans" data-season={christmas ? 'christmas' : undefined}>
      <StudentPortalHeader studentName={studentName} current="assessments" equippedFrame={rewards.equippedFrame} />
      <StudentRewardCelebration />
      <main id="student-main" tabIndex={-1} className="portal-container field-desk-main">
        <header className="field-desk-intro">
          <div className="field-index"><span>Student workspace</span><time dateTime={schoolDay.format(date)}><CalendarDays size={15} aria-hidden="true" />{schoolDate.format(date)}</time></div>
          <h1 className="text-balance">Study Desk</h1>
          <div className="field-desk-greeting">
            <p>{christmas ? 'Merry Christmas' : 'Welcome back'}{firstName ? `, ${firstName}!` : '!'}</p>
            {christmas && <Link className="field-season" href="/student/profile#avatar-settings"><TreePine size={15} aria-hidden="true" /><span>Christmas portraits <span className="sr-only">({christmasSeasonLabel}, India time)</span></span><ArrowUpRight size={14} aria-hidden="true" /></Link>}
          </div>
        </header>
        <section className="field-next" aria-labelledby="next-assessment-heading">
          <div className="field-next-copy">
            <p className="field-next-label"><span />{next ? 'Next up' : 'Up to date'}</p>
            <h2 id="next-assessment-heading">{next?.title ?? 'You’re all caught up'}</h2>
            <p>{resume ? 'Pick up where you left off.' : ready ? 'Have your teacher’s access code ready to begin.' : 'New assessments will appear here when they’re ready. In the meantime, explore your class materials.'}</p>
            {next?.paper && <p className="field-next-meta">{next.paper.subject} · {next.paper.duration_minutes} min · {next.paper.total_marks} marks</p>}
            {resume ? <Link className="portal-button field-next-action" href={`/student/assessments/${resume.id}`}>Resume assessment <ArrowRight size={17} aria-hidden="true" /></Link>
              : ready ? <ReadyAssessmentLink assessmentId={ready.id} />
                : <Link className="portal-button field-next-action" href="/student/resources">Browse resources <ArrowRight size={17} aria-hidden="true" /></Link>}
          </div>
          {christmas ? <ChristmasDeskArt /> : <div className="field-next-mark" aria-hidden="true"><Image src="/study-nook.png" alt="" width={210} height={210} /><span>{next ? <ClipboardList /> : <Check />}</span></div>}
        </section>
        <StudyDeskToday rewards={rewards} fact={dailyFact} sprint={sprint} />
        <div className="field-desk-work">
          <section aria-labelledby="assessment-queue-heading" className="field-queue">
            <div className="field-section-title"><h2 id="assessment-queue-heading"><span className="field-section-number" aria-hidden="true">01</span>Assessment queue</h2><span>{assessments.length} {assessments.length === 1 ? 'assessment' : 'assessments'}</span></div>
            <StudentAssessmentList assessments={assessments} />
          </section>
          <aside className="field-tools" aria-labelledby="study-tools-heading">
            <div className="field-section-title"><h2 id="study-tools-heading"><span className="field-section-number" aria-hidden="true">02</span>Study tools</h2></div>
            <ul>
              {studyTools.map(({ label, description, href, icon: Icon }) => <li key={href}>
                <Link href={href}><span className="field-tool-icon"><Icon size={18} aria-hidden="true" /></span><span><strong>{label}</strong><small>{description}</small></span><ArrowUpRight size={16} aria-hidden="true" /></Link>
              </li>)}
            </ul>
          </aside>
        </div>
      </main>
      <LazyCharacterSays key={studentId} studentId={studentId} examInProgress={!!resume} submittedAt={Math.max(0, ...assessments.map(item => Date.parse(item.attempt?.submitted_at ?? '') || 0)) || null} />
    </div>
  )
}
