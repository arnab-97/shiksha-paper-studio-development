import Image from 'next/image'
import Link from 'next/link'
import { CharacterSpotlight } from '../characters/character-spotlight'
import { isChristmasSeason } from '../christmas-season'
import type { Character } from '@/lib/student-characters'
import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, CalendarDays, CircleCheck, Clock3, Keyboard, MessageCircle, NotebookPen, Palette } from 'lucide-react'
import { StudyDeskArt } from '../../study-desk-art'
import { StudentPortalHeader } from '../student-portal-header'
import { StudentAssessmentList, type Assessment } from './student-assessment-list'

const schoolDate = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })
const schoolDay = new Intl.DateTimeFormat('en-CA', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Kolkata' })

const studyTools = [
  { label: 'Typing practice', href: '/student/typing', icon: Keyboard },
  { label: 'Character Studio', href: '/student/characters', icon: Palette },
  { label: 'Storybook Studio', href: '/student/storybooks', icon: BookOpen },
  { label: 'Study buddy chat', href: '/student/chat', icon: MessageCircle },
]

export function StudentDashboard({ studentName, assessments, date, character }: { studentName: string; assessments: Assessment[]; date: Date; character: Character | null }) {
  const christmas = isChristmasSeason(date)
  const firstName = studentName.trim().split(/\s+/)[0]
  const resume = assessments.find(assessment => assessment.attempt?.status === 'in_progress')
  const nextReady = assessments.find(assessment => !assessment.attempt)
  const ready = assessments.filter(assessment => !assessment.attempt).length
  const inProgress = assessments.filter(assessment => assessment.attempt?.status === 'in_progress').length
  const counts = [
    { label: 'To start', number: ready, icon: BookOpen, status: 'ready' },
    { label: 'In progress', number: inProgress, icon: Clock3, status: 'progress' },
    { label: 'Submitted', number: assessments.length - ready - inProgress, icon: CircleCheck, status: 'submitted' },
  ]

  return (
    <div className="portal-page desk-page">
      <StudentPortalHeader studentName={studentName} current="assessments" christmas={christmas} />
      <main id="student-main" tabIndex={-1} className="portal-container desk-container">
        <div className="desk-context">
          <span><NotebookPen size={16} aria-hidden="true" /> Student workspace</span>
          <time dateTime={schoolDay.format(date)}><CalendarDays size={16} aria-hidden="true" /> {schoolDate.format(date)}</time>
        </div>
        <section className="desk-hero" data-season={christmas ? 'christmas' : undefined} aria-labelledby="desk-heading">
          <div className="desk-hero-copy">
            <p className="studio-kicker">{christmas ? 'Christmas at the Study Desk' : 'STUDENT PORTAL'}</p>
            <h1 id="desk-heading" className="desk-hero-title font-serif text-balance">My study <em>desk.</em></h1>
            <p className="desk-greeting">{firstName ? `Welcome back, ${firstName}.` : 'Welcome back.'}</p>
            <p className="desk-intro">{resume ? `Pick up where you left off on ${resume.title}.` : nextReady ? `${nextReady.title} is ready. Enter the access code from your teacher to start.` : 'Check your assignments or open the materials your teachers have shared.'}</p>
            {resume ? (
              <Link className="portal-button desk-cta" href={`/student/assessments/${resume.id}`}>Resume assessment <ArrowRight size={17} aria-hidden="true" /></Link>
            ) : ready ? (
              <a className="portal-button desk-cta" href="#ready-assessments">See what’s ready <ArrowDown size={17} aria-hidden="true" /></a>
            ) : (
              <Link className="portal-button desk-cta" href="/student/resources">Browse class resources <ArrowRight size={17} aria-hidden="true" /></Link>
            )}
          </div>
          {christmas ? (
            <div className="desk-art desk-christmas-art" aria-hidden="true">
              <Image src="/christmas-study-desk.webp" alt="" fill loading="eager" />
            </div>
          ) : (
            <StudyDeskArt className="desk-art" eager />
          )}
        </section>
        <dl className="desk-stats" aria-label="Available assessment summary">
          {counts.map(({ label, number, icon: Icon, status }) => (
            <div className="desk-stat" key={status}>
              <dt><span className="desk-stat-icon" data-status={status} aria-hidden="true"><Icon size={19} /></span>{label}</dt>
              <dd>{number}</dd>
            </div>
          ))}
        </dl>
        <div className="desk-content">
          <section aria-labelledby="assessments-heading">
            <div className="desk-content-heading">
              <h2 id="assessments-heading" className="font-serif">My assessments</h2>
              <p>{assessments.length === 1 ? '1 assessment' : `${assessments.length} assessments`}</p>
            </div>
            <StudentAssessmentList assessments={assessments} />
          </section>
          <aside className="desk-tools" aria-labelledby="study-tools-heading">
            <h2 id="study-tools-heading" className="font-serif">Study tools</h2>
            <div className="desk-tool-links">
              {studyTools.map(({ label, href, icon: Icon }) => (
                <Link key={href} href={href}><Icon size={18} aria-hidden="true" /> {label} <ArrowUpRight size={16} aria-hidden="true" /></Link>
              ))}
            </div>
          </aside>
        </div>
        <CharacterSpotlight character={character} />
      </main>
    </div>
  )
}
