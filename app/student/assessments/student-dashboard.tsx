import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, ArrowUpRight, BookOpen, CalendarDays, Keyboard, PartyPopper, Sparkle } from 'lucide-react'
import { BrainBreakCard } from './brain-break/brain-break-card'
import { LazyCharacterSays } from '../lazy-character'
import { newYearSeasonLabel, isNewYearSeason } from '../new-year-season'
import { StudentPortalHeader } from '../student-portal-header'
import { ReadyAssessmentLink, StudentAssessmentList, type Assessment } from './student-assessment-list'
import { DeskProgress, StudyDeskToday, type DeskFact, type DeskRewards, type DeskSprint } from './study-desk-today'
import { StudentDeviceInvite } from '../notifications/student-device-invite'
import { StudentRewardCelebration } from '../reward-celebration'

const schoolDate = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })
const schoolDay = new Intl.DateTimeFormat('sv-SE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Kolkata' })
const schoolYear = new Intl.DateTimeFormat('en-IN', { year: 'numeric', timeZone: 'Asia/Kolkata' })

const studyTools = [
  { label: 'Class resources', description: 'Notes and materials from your teachers', href: '/student/resources', icon: BookOpen },
  { label: 'Storybook Studio', description: 'Write and illustrate a book', href: '/student/storybooks', icon: BookOpen },
  { label: 'Typing Practice', description: 'Build speed and accuracy', href: '/student/typing', icon: Keyboard },
]

export function StudentDashboard({ studentId, studentName, assessments, date, rewards, dailyFact, sprint }: { studentId: string; studentName: string; assessments: Assessment[]; date: Date; rewards: DeskRewards; dailyFact: DeskFact; sprint: DeskSprint }) {
  const firstName = studentName.trim().split(/\s+/)[0]
  const resume = assessments.find(assessment => assessment.attempt?.status === 'in_progress')
  const ready = assessments.find(assessment => !assessment.attempt && !assessment.missed)
  const next = resume ?? ready
  const newYear = isNewYearSeason(date)
  return (
    <div className="portal-page field-desk font-sans" data-season={newYear ? 'new-year' : undefined}>
      <StudentPortalHeader studentName={studentName} current="assessments" equippedFrame={rewards.equippedFrame} />
      <StudentRewardCelebration />
      <main id="student-main" tabIndex={-1} className="portal-container field-desk-main">
        <header className="desk-studio-hero">
          <div className="desk-studio-copy">
            <time dateTime={schoolDay.format(date)}><CalendarDays size={15} aria-hidden="true" />{schoolDate.format(date)}</time>
            <h1 className="text-balance">Study Desk</h1>
            <p className="text-balance">{newYear ? `Happy New Year${firstName ? `, ${firstName}` : ''}! Ready to level up in ${schoolYear.format(date)}?` : `Welcome back${firstName ? `, ${firstName}` : ''}!`}</p>
            {newYear && <Link className="field-season" href="/student/profile#avatar-settings"><PartyPopper size={15} aria-hidden="true" /><span>New Year portraits &amp; badges <span className="sr-only">({newYearSeasonLabel}, India time)</span></span><ArrowUpRight size={14} aria-hidden="true" /></Link>}
          </div>
          <Image className="desk-studio-art" src="/student/desk-studio.webp" alt="" width={1200} height={800} sizes="(max-width: 599px) 53vw, 480px" preload />
          {newYear && <div className="desk-year-art" aria-hidden="true">
            <span className="desk-year-mark">{schoolYear.format(date)}</span>
            <span className="desk-year-trail"><Sparkle size={22} /></span>
            <span className="desk-year-trail"><Sparkle size={16} /></span>
            <span className="desk-year-trail"><Sparkle size={12} /></span>
          </div>}
        </header>
        <DeskProgress key={`${studentId}:${schoolDay.format(date)}`} rewards={rewards} />
        <div className="field-desk-work desk-studio-work">
          <div className="desk-studio-column">
            <section className="desk-studio-focus" aria-labelledby="next-assessment-heading">
              <div className="field-next-copy">
                <p className="field-next-label"><span />{next ? 'Next assessment' : 'Today’s activity'}</p>
                <h2 id="next-assessment-heading">{next?.title ?? (sprint.submitted ? 'Daily Sprint complete' : 'Daily Sprint')}</h2>
                <p>{resume ? 'Pick up where you left off.' : ready ? 'Have your teacher’s access code ready to begin.' : sprint.submitted ? 'Review your answers before tomorrow’s set.' : sprint.topic || 'A fresh set of ten questions, made for your class.'}</p>
                {next?.paper && <p className="field-next-meta">{next.paper.subject} · {next.paper.duration_minutes} min · {next.paper.total_marks} marks</p>}
                {resume ? <Link className="portal-button field-next-action" href={`/student/assessments/${resume.id}`}>Resume assessment <ArrowRight size={17} aria-hidden="true" /></Link>
                  : ready ? <ReadyAssessmentLink assessmentId={ready.id} />
                    : <Link className="portal-button field-next-action" href="/student/sprint">{sprint.submitted ? 'Review answers' : sprint.ready ? 'Start Daily Sprint' : 'Open Daily Sprint'} <ArrowRight size={17} aria-hidden="true" /></Link>}
              </div>
            </section>
            <section aria-labelledby="assessment-queue-heading" className="field-queue">
              <div className="field-section-title"><h2 id="assessment-queue-heading">Assessment queue</h2><span>{assessments.length} {assessments.length === 1 ? 'assessment' : 'assessments'}</span></div>
              <StudentAssessmentList assessments={assessments} />
            </section>
          </div>
          <aside className="field-tools desk-studio-column" aria-labelledby="study-tools-heading">
            <StudyDeskToday fact={dailyFact} sprint={sprint} showSprint={Boolean(next) || Boolean(sprint.submitted)} />
            {!resume && <BrainBreakCard key={studentId} studentId={studentId} season={newYear && schoolYear.format(date) === '2027'} canPreview={process.env.NODE_ENV === 'development' || process.env.VERCEL_ENV === 'preview'} />}
            <div className="field-section-title"><h2 id="study-tools-heading">Study tools</h2></div>
            <ul>
              {studyTools.map(({ label, description, href, icon: Icon }) => <li key={href}>
                <Link href={href}><span className="field-tool-icon"><Icon size={18} aria-hidden="true" /></span><span><strong>{label}</strong><small>{description}</small></span><ArrowUpRight size={16} aria-hidden="true" /></Link>
              </li>)}
            </ul>
            <StudentDeviceInvite />
          </aside>
        </div>
      </main>
      <LazyCharacterSays key={studentId} studentId={studentId} examInProgress={!!resume} submittedAt={Math.max(0, ...assessments.map(item => Date.parse(item.attempt?.submitted_at ?? '') || 0)) || null} />
    </div>
  )
}
