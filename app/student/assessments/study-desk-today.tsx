'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, Clock3, Flame, Sparkles, Star, Target, Zap } from 'lucide-react'
import { AnimatedNumber, celebrateStudentReward } from '../reward-celebration'

export type DeskRewards = { xp: number; stars: number; currentStreak: number; longestStreak: number; checkedInToday: boolean; level: number; levelXp: number; nextUnlock: { id: string; name: string; cost: number; starsNeeded: number; category: string } | null; equippedFrame: string }
export type DeskFact = { subject: string; fact: string; source: string; date: string } | null
export type DeskSprint = {
  ready: boolean
  date: string
  setId?: string
  subject?: string
  topic?: string
  submitted?: boolean
  score?: number | null
  correctCount?: number | null
  total?: number
  nextPreview?: { subject: string; topic: string; date: string } | null
}

function summaryLine(rewards: DeskRewards) {
  return `${rewards.currentStreak}-day streak · Level ${rewards.level}`
}

export function StudyDeskToday({ rewards, fact, sprint }: { rewards: DeskRewards; fact: DeskFact; sprint: DeskSprint }) {
  const [profile, setProfile] = useState(rewards)
  const [checking, setChecking] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [newBadges, setNewBadges] = useState<string[]>([])
  const sprintPercent = Math.max(0, Math.min(100, sprint.score ?? 0))

  async function checkIn() {
    if (checking) return
    setChecking(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/student/checkin', { method: 'POST' })
      const data = await response.json().catch(() => null)
      if (!response.ok || !data?.profile) throw new Error(data?.error || 'Check-in could not be saved. Please try again.')
      const next = data.profile as DeskRewards
      setProfile({ ...next })
      if (data.alreadyCheckedIn) setMessage('You already checked in today. Come back tomorrow to keep your streak.')
      else {
        const earnedBadges = (data.newBadges ?? []).map((badge: { name: string }) => badge.name)
        setMessage(`+${data.awarded?.xp ?? 0} XP and +${data.awarded?.stars ?? 0} stars for checking in.`)
        setNewBadges(earnedBadges)
        celebrateStudentReward({ title: earnedBadges.length ? 'Badge earned' : next.level > profile.level ? 'Level up' : 'Daily check-in complete', detail: [...earnedBadges, `+${data.awarded?.xp ?? 0} XP`, `+${data.awarded?.stars ?? 0} stars`].join(' · ') })
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Check-in could not be saved. Please try again.')
    } finally {
      setChecking(false)
    }
  }

  return <section className="desk-today" aria-label="Today at a glance">
    <article className="desk-today-card desk-checkin" data-streak={profile.currentStreak > 0 ? 'true' : 'false'} aria-labelledby="desk-checkin-heading">
      <div className="desk-today-head">
        <span className="desk-today-icon desk-today-icon-amber"><Flame size={18} aria-hidden="true" /></span>
        <div><h2 id="desk-checkin-heading">Daily check-in</h2><p>{summaryLine(profile)}</p></div>
      </div>
      <dl className="desk-stats">
        <div><dt>XP</dt><dd><AnimatedNumber value={profile.xp} /></dd></div>
        <div><dt>Stars</dt><dd><AnimatedNumber value={profile.stars} /></dd></div>
        <div><dt>Streak</dt><dd><AnimatedNumber value={profile.currentStreak} />d</dd></div>
      </dl>
      {profile.nextUnlock && <div className="desk-next-unlock" aria-label={`Next reward: ${profile.nextUnlock.name}`}><span>Next unlock</span><strong>{profile.nextUnlock.name}</strong><progress value={Math.min(profile.stars, profile.nextUnlock.cost)} max={Math.max(1, profile.nextUnlock.cost)} aria-label={`${Math.min(profile.stars, profile.nextUnlock.cost)} of ${profile.nextUnlock.cost} stars toward ${profile.nextUnlock.name}`} /><small>{profile.nextUnlock.starsNeeded > 0 ? `${profile.nextUnlock.starsNeeded} stars to go` : 'Mastery milestone in progress'}</small><Link href="/student/profile#rewards-heading">View rewards <ArrowRight size={14} aria-hidden="true" /></Link></div>}
      {profile.checkedInToday
        ? <p className="desk-checkin-done"><Check size={16} aria-hidden="true" /> Checked in today</p>
        : <button type="button" className="portal-button desk-checkin-button" disabled={checking} onClick={() => void checkIn()}>{checking ? 'Checking in…' : 'Check in for today'}</button>}
      {message && <p className="desk-today-note" role="status">{message}{newBadges.length ? ` New badge: ${newBadges.join(', ')}.` : ''}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <p className="desk-today-foot"><Link href="/student/profile">My profile &amp; rewards <ArrowRight size={14} aria-hidden="true" /></Link></p>
    </article>

    <article className="desk-today-card desk-fact" id="daily-fact" aria-labelledby="desk-fact-heading">
      <div className="desk-today-head">
        <span className="desk-today-icon desk-today-icon-green"><Sparkles size={18} aria-hidden="true" /></span>
        <div><h2 id="desk-fact-heading">Daily fact</h2><p>{fact ? `${fact.subject} · ${fact.source === 'ai' ? 'Curriculum-grounded' : 'Curated'}` : 'Syllabus fact of the day'}</p></div>
      </div>
      <blockquote className="desk-fact-quote">{fact ? fact.fact : 'Today’s syllabus fact is being prepared. Check back shortly.'}</blockquote>
      <p className="desk-today-foot"><span className="sr-only">Also delivered to your</span><Link href="/student/notifications">Notification centre <ArrowRight size={14} aria-hidden="true" /></Link></p>
    </article>

    <article className={`desk-today-card desk-sprint${sprint.submitted && sprint.correctCount === sprint.total ? ' desk-sprint-perfect' : ''}`} aria-labelledby="desk-sprint-heading">
      <div className="desk-today-head">
        <span className="desk-today-icon desk-today-icon-blue"><Zap size={18} aria-hidden="true" /></span>
        <div><h2 id="desk-sprint-heading">Daily Sprint</h2><p>10 MCQs · {sprint.ready ? sprint.subject : 'Every day'}</p></div>
      </div>
      {sprint.ready ? <>
        <p className="desk-sprint-topic">{sprint.topic}</p>
        {sprint.submitted
          ? <>
            <div className="desk-sprint-completion">
              <div className="desk-sprint-ring" role="img" aria-label={`${sprintPercent}% score`} style={{ background: `conic-gradient(var(--sp-success) ${sprintPercent}%, var(--sp-line) 0)` }}>
                <span><strong>{sprintPercent}%</strong><small>score</small></span>
              </div>
              <div className="desk-sprint-completion-copy">
                <p className="desk-sprint-result"><Target size={16} aria-hidden="true" /> Complete · {sprint.correctCount ?? 0}/{sprint.total ?? 10}</p>
                {sprint.nextPreview && <p className="desk-sprint-next"><Clock3 size={15} aria-hidden="true" /> Tomorrow: <strong>{sprint.nextPreview.subject}</strong> · {sprint.nextPreview.topic}</p>}
              </div>
            </div>
            <Link className="portal-button portal-button-secondary desk-sprint-link" href="/student/sprint">Review answers <ArrowRight size={16} aria-hidden="true" /></Link>
          </>
          : <><p className="desk-sprint-meta"><Star size={15} aria-hidden="true" /> Earn XP and stars for finishing today&apos;s set.</p><Link className="portal-button desk-sprint-link" href="/student/sprint">Start today&apos;s sprint <ArrowRight size={16} aria-hidden="true" /></Link></>}
      </> : <>
        <p className="desk-sprint-topic">A fresh set of 10 MCQs is built for your class each day from the syllabus, textbooks and past exams.</p>
        <Link className="portal-button desk-sprint-link" href="/student/sprint">Open Daily Sprint <ArrowRight size={16} aria-hidden="true" /></Link>
      </>}
    </article>
  </section>
}
