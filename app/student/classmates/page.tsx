import { redirect } from 'next/navigation'
import { CalendarClock, Trophy, UsersRound } from 'lucide-react'
import { getActiveCharacterStudent } from '@/lib/student-characters'
import { listClassmates } from '@/lib/student-classmates'
import { indiaDate, studentMonth } from '@/lib/portal-time'
import { StudentPortalHeader } from '../student-portal-header'
import { ClassmateRow } from './classmate-card'

export const metadata = { title: 'Classmates leaderboard | shiksha.studio', robots: { index: false, follow: false } }

export default async function ClassmatesPage() {
  const viewer = await getActiveCharacterStudent()
  if (!viewer) redirect('/student/login')
  const rows = await listClassmates(viewer.id).catch(() => null)
  const podium = (rows ?? []).slice(0, 3).filter(student => student.xp > 0 || student.stars > 0)
  const podiumIds = new Set(podium.map(student => student.id))
  const remaining = (rows ?? []).filter(student => !podiumIds.has(student.id))
  const maxXp = Math.max(1, ...(rows ?? []).map(student => student.xp))
  const ownRank = (rows ?? []).find(student => student.id === viewer.id)
  const now = new Date()
  const { daysLeft, nextAt } = studentMonth(now)
  const monthName = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(now)
  return <div className="portal-page profile-page">
    <StudentPortalHeader studentName={viewer.full_name} current="classmates" />
    <main id="student-main" tabIndex={-1} className="portal-container profile-container classmate-page">
      <header className="profile-intro"><p className="studio-kicker"><Trophy size={17} aria-hidden="true" /> MONTHLY LEADERBOARD</p><h1 className="font-serif text-balance">Classmates</h1><p><UsersRound size={17} aria-hidden="true" /> Class {viewer.class_level} · Section {viewer.section}</p></header>
      <section className="classmate-cycle" aria-label="Leaderboard reset"><CalendarClock size={22} aria-hidden="true" /><div><strong>Resets in {daysLeft} {daysLeft === 1 ? 'day' : 'days'}</strong><p>{monthName} rankings use monthly XP and stars earned. Your lifetime XP and spendable star balance are on your profile.</p></div><time dateTime={nextAt}>1 {new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(nextAt))} · 12:00 AM IST</time></section>
      {rows === null ? <p className="profile-card classmate-status" role="status">Rankings are temporarily unavailable.</p> : rows.length ? <section className="profile-card classmate-standings" aria-labelledby="classmate-standings-heading">
        <div className="classmate-standings-head"><h2 id="classmate-standings-heading">Class standings</h2><p>Ranked by XP, then by stars earned. {rows.length} {rows.length === 1 ? 'student' : 'students'}</p></div>
        {ownRank && <div className="classmate-your-rank" aria-label={`Your rank is ${ownRank.rank}`}><span>Your rank</span><strong>#{ownRank.rank}</strong><span>{ownRank.xp.toLocaleString('en-IN')} XP this month</span></div>}
        {podium.length > 0 && <ol className="classmate-list classmate-podium" aria-label="Leaderboard highlights">{podium.map(student => <ClassmateRow key={student.id} student={student} isViewer={viewer.id === student.id} maxXp={maxXp} />)}</ol>}
        {remaining.length > 0 && <ol className="classmate-list" aria-label={podium.length ? 'Other classmates' : 'Class rankings'}>{remaining.map(student => <ClassmateRow key={student.id} student={student} isViewer={viewer.id === student.id} maxXp={maxXp} />)}</ol>}
        <p className="classmate-date">As of <time dateTime={indiaDate(0, now)}>{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(now)}</time></p>
      </section> : <p className="profile-card classmate-status">No classmates are available in this section yet.</p>}
    </main>
  </div>
}
