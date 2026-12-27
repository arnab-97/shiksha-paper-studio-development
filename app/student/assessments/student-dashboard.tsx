import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, ArrowUpRight, BookOpen, ChevronDown, ClipboardCheck, Keyboard, Lightbulb, Sparkles, TreePine, Zap } from 'lucide-react'
import { christmasSeasonLabel, isChristmasSeason } from '../christmas-season'
import { StudentPortalHeader } from '../student-portal-header'
import { ReadyAssessmentLink, StudentAssessmentList, type Assessment } from './student-assessment-list'
import { StudyDeskToday, type DeskFact, type DeskRewards, type DeskSprint } from './study-desk-today'
import { StudentRewardCelebration } from '../reward-celebration'

const studyTools = [
  { label: 'Daily Sprint', description: '10 MCQs, fresh every day', href: '/student/sprint', icon: Zap, tone: 'mint' },
  { label: 'Storybook Studio', description: 'Write and illustrate a book', href: '/student/storybooks', icon: BookOpen, tone: 'violet' },
  { label: 'Typing Practice', description: 'Build speed and accuracy', href: '/student/typing', icon: Keyboard, tone: 'amber' },
]

export function StudentDashboard({ studentId, studentName, classLabel, assessments, date, rewards, dailyFact, sprint }: { studentId: string; studentName: string; classLabel?: string; assessments: Assessment[]; date: Date; rewards: DeskRewards; dailyFact: DeskFact; sprint: DeskSprint }) {
  const firstName = studentName.trim().split(/\s+/)[0]
  const resume = assessments.find(assessment => assessment.attempt?.status === 'in_progress')
  const ready = assessments.find(assessment => !assessment.attempt && !assessment.missed)
  const next = resume ?? ready
  const christmas = isChristmasSeason(date)
  const activeCount = assessments.filter(item => item.attempt?.status === 'in_progress' || (!item.attempt && !item.missed)).length
  const queue = <section aria-labelledby="assessment-queue-heading" className="studio-queue studio-panel">
    <div className="studio-card-heading"><span className="studio-sequence" aria-hidden="true">01</span><h2 id="assessment-queue-heading">Assessment Queue</h2><span className="studio-status"><i />{activeCount ? `${activeCount} active` : 'All clear'}</span></div>
    <div className="studio-queue-body" data-active={Boolean(next)}>
      <span className="studio-queue-stamp" aria-hidden="true"><ClipboardCheck size={27} strokeWidth={1.45} /></span>
      <div><h3>{next?.title ?? 'You’re all caught up'}</h3><p>{resume ? 'Pick up where you left off.' : ready ? 'Have your teacher’s access code ready to begin.' : 'No assessments are waiting for you. Take a breather or explore your class materials.'}</p>
        {next?.paper && <p className="studio-queue-meta">{next.paper.subject} · {next.paper.duration_minutes} min · {next.paper.total_marks} marks</p>}
      </div>
      {resume ? <Link className="portal-button" href={`/student/assessments/${resume.id}`}>Resume assessment <ArrowRight size={16} aria-hidden="true" /></Link>
        : ready ? <ReadyAssessmentLink assessmentId={ready.id} /> : <Link className="portal-button portal-button-secondary" href="/student/resources">Browse resources <ArrowRight size={16} aria-hidden="true" /></Link>}
    </div>
    {assessments.length > 0 && <StudentAssessmentList assessments={assessments} />}
  </section>
  return <div className="portal-page field-desk font-sans">
    <StudentPortalHeader studentName={studentName} current="assessments" equippedFrame={rewards.equippedFrame} metrics={rewards} classLabel={classLabel} buddy={{ studentId, examInProgress: Boolean(resume), submittedAt: Math.max(0, ...assessments.map(item => Date.parse(item.attempt?.submitted_at ?? '') || 0)) || null }} />
    <StudentRewardCelebration />
    <main id="student-main" tabIndex={-1} className="portal-container field-desk-main">
      <header className="field-desk-intro studio-hero">
        <Image src="/student/obsidian-desk.webp" alt="" fill preload sizes="(min-width: 1440px) 1120px, (min-width: 900px) calc(100vw - 300px), 100vw" />
        <div className="studio-hero-copy">
          <p className="studio-eyebrow"><Sparkles size={15} aria-hidden="true" /> Your learning studio</p>
          <h1 className="text-balance">Study <em>Desk.</em></h1>
          <p className="studio-greeting">{christmas ? 'Merry Christmas' : 'Welcome back'}{firstName ? `, ${firstName}!` : '!'}</p>
          <p className="studio-hero-tagline">Small steps make big progress.</p>
          {christmas && <Link className="studio-season" href="/student/profile#avatar-settings"><TreePine size={15} aria-hidden="true" /> Christmas portraits <span className="sr-only">({christmasSeasonLabel}, India time)</span><ArrowUpRight size={14} aria-hidden="true" /></Link>}
        </div>
      </header>
      <StudyDeskToday studentId={studentId} queue={queue} rewards={rewards} fact={dailyFact} sprint={sprint} />
      <section className="studio-tools" aria-labelledby="study-tools-heading">
        <div className="studio-card-heading"><span className="studio-sequence" aria-hidden="true">02</span><h2 id="study-tools-heading">Study Tools</h2></div>
        <ul>
          {studyTools.map(({ label, description, href, icon: Icon, tone }) => <li key={href}>
            <Link className="studio-panel" href={href} data-tone={tone}><span className="studio-tool-icon"><Icon size={19} aria-hidden="true" /></span><span><strong>{label}</strong><small>{description}</small></span><ArrowUpRight size={17} aria-hidden="true" /></Link>
          </li>)}
        </ul>
      </section>
      <details className="studio-study-note studio-panel"><summary><Lightbulb size={18} aria-hidden="true" /><strong>Study note</strong><span>Make it stick</span><ChevronDown size={17} aria-hidden="true" /></summary><p>After reading a page, close the book and write down three things you remember. Then check the page and fill in what you missed.</p></details>
    </main>
  </div>
}
