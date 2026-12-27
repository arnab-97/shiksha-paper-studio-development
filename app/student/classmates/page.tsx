import { redirect } from 'next/navigation'
import { CalendarClock, Trophy, UsersRound } from 'lucide-react'
import { getActiveCharacterStudent } from '@/lib/student-characters'
import { listClassmates } from '@/lib/student-classmates'
import { indiaDate, studentMonth } from '@/lib/portal-time'
import { StudentPortalHeader } from '../student-portal-header'
import { ClassmatePodium, ClassmateRow } from './classmate-card'

export const metadata = { title: 'Classmates leaderboard | shiksha.studio', robots: { index: false, follow: false } }

export default async function ClassmatesPage() {
  const viewer = await getActiveCharacterStudent()
  if (!viewer) redirect('/student/login')
  const rows = await listClassmates(viewer.id).catch(() => null)
  const now = new Date()
  const { daysLeft, nextAt } = studentMonth(now)
  const monthName = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(now)
  return <div className="portal-page profile-page">
    <StudentPortalHeader studentName={viewer.full_name} current="classmates" classLabel={`Class ${viewer.class_level} · ${viewer.section}`} />
    <main id="student-main" tabIndex={-1} className="portal-container profile-container classmate-page">
      <header className="profile-intro"><p className="studio-kicker"><Trophy size={17} aria-hidden="true" /> MONTHLY LEADERBOARD</p><h1 className="font-serif text-balance">Classmates <em>Leaderboard.</em></h1><p><UsersRound size={17} aria-hidden="true" /> Class {viewer.class_level} · Section {viewer.section}</p></header>
      <section className="classmate-cycle" aria-label="Leaderboard reset"><CalendarClock size={22} aria-hidden="true" /><div><strong>Resets in {daysLeft} {daysLeft === 1 ? 'day' : 'days'}</strong><p>{monthName} rankings count only this month&apos;s earnings. Lifetime XP stays on your profile.</p></div><time dateTime={nextAt}>1 {new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(nextAt))} · 12:00 AM IST</time></section>
      {rows && rows.length > 0 && <ClassmatePodium students={rows.filter(student => student.rank <= 3 && student.xp > 0).slice(0, 3)} viewerId={viewer.id} />}
      {rows === null ? <p className="profile-card classmate-status" role="status">Rankings are temporarily unavailable.</p> : rows.length ? <section className="profile-card classmate-standings" aria-labelledby="classmate-standings-heading">
        <div className="classmate-standings-head"><h2 id="classmate-standings-heading">Class standings</h2><p>Ranked by XP, then by stars earned. {rows.length} {rows.length === 1 ? 'student' : 'students'}</p></div>
        <ol className="classmate-list">{rows.map(student => <ClassmateRow key={student.id} student={student} isViewer={viewer.id === student.id} />)}</ol>
        <p className="classmate-date">As of <time dateTime={indiaDate(0, now)}>{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(now)}</time></p>
      </section> : <p className="profile-card classmate-status">No classmates are available in this section yet.</p>}
    </main>
  </div>
}
