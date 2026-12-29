'use client'

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import useSWRMutation from 'swr/mutation'
import Link from 'next/link'
import { ArrowRight, Clock3, Flame, Sparkles, Star, Target, Zap } from 'lucide-react'
import { AnimatedNumber, celebrateStudentReward } from '../reward-celebration'

export type DeskRewards = { xp: number; stars: number; currentStreak: number; checkedInToday: boolean; level: number; levelXp: number; equippedFrame: string; monthly: { xp: number; stars: number } | null }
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

type CheckInResult = {
  profile: Omit<DeskRewards, 'equippedFrame' | 'monthly'>
  monthly: DeskRewards['monthly']
  awarded: { xp: number; stars: number }
  alreadyCheckedIn: boolean
  newBadges: { name: string }[]
}

async function saveCheckIn(endpoint: string): Promise<CheckInResult> {
  const response = await fetch(endpoint, { method: 'POST' })
  if (!response.ok) throw new Error('Daily check-in is temporarily unavailable.')
  return response.json()
}

export function DeskProgress({ rewards }: { rewards: DeskRewards }) {
  const started = useRef(false)
  const [error, setError] = useState(false)
  const { data, trigger } = useSWRMutation('/api/student/checkin', saveCheckIn)
  const profile = data?.profile ?? rewards
  const monthly = data ? data.monthly : rewards.monthly

  useEffect(() => {
    if (rewards.checkedInToday || started.current) return
    started.current = true
    void trigger().then(result => {
      if (!result.alreadyCheckedIn) celebrateStudentReward({
        title: `Day ${result.profile.currentStreak} streak!`,
        detail: [`+${result.awarded.xp} XP`, `+${result.awarded.stars} stars`, ...result.newBadges.map(badge => badge.name)].join(' · '),
      })
    }).catch(() => setError(true))
  }, [rewards.checkedInToday, trigger])

  return <section className="desk-studio-progress" aria-label="Your study progress">
    <div className="desk-studio-streak">
      <span className="desk-today-icon desk-today-icon-amber"><Flame size={21} aria-hidden="true" /></span>
      <div><strong><AnimatedNumber value={profile.currentStreak} />-day streak</strong><small role="status">{profile.checkedInToday ? 'Checked in today' : error ? 'Check-in unavailable' : 'Checking in…'}</small></div>
    </div>
    <div className="desk-studio-level">
      <div><strong>Level {profile.level}</strong><small>{profile.levelXp} / 100 XP</small></div>
      <div className="desk-studio-meter" role="progressbar" aria-label="XP toward next level" aria-valuenow={profile.levelXp}><span style={{ width: `${profile.levelXp}%` }} /></div>
    </div>
    <dl className="desk-studio-totals">
      <div><dt>Lifetime XP</dt><dd><AnimatedNumber value={profile.xp} /></dd></div>
      <div><dt>Stars balance</dt><dd><AnimatedNumber value={profile.stars} /></dd></div>
      <div><dt>This month</dt><dd>{monthly ? `${monthly.xp} XP · ${monthly.stars} stars` : 'Unavailable'}</dd></div>
    </dl>
  </section>
}

function trackDeskCardTilt(event: ReactPointerEvent<HTMLElement>) {
  if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const card = event.currentTarget
  const bounds = card.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return
  const x = (event.clientX - bounds.left) / bounds.width
  const y = (event.clientY - bounds.top) / bounds.height
  card.style.setProperty('--tilt-x', `${(0.5 - y) * 6}deg`)
  card.style.setProperty('--tilt-y', `${(x - 0.5) * 6}deg`)
  card.dataset.tiltActive = 'true'
}

function resetDeskCardTilt(event: ReactPointerEvent<HTMLElement>) {
  const card = event.currentTarget
  card.style.removeProperty('--tilt-x')
  card.style.removeProperty('--tilt-y')
  delete card.dataset.tiltActive
}

export function StudyDeskToday({ fact, sprint, showSprint }: { fact: DeskFact; sprint: DeskSprint; showSprint: boolean }) {
  const sprintPercent = Math.max(0, Math.min(100, sprint.score ?? 0))

  return <section className="desk-today desk-studio-daily" aria-label="Today at a glance">
    <article className="desk-today-card desk-fact" id="daily-fact" aria-labelledby="desk-fact-heading" onPointerMove={trackDeskCardTilt} onPointerLeave={resetDeskCardTilt}>
      <div className="desk-today-head">
        <span className="desk-today-icon desk-today-icon-green"><Sparkles size={18} aria-hidden="true" /></span>
        <div><h2 id="desk-fact-heading">Daily fact</h2><p>{fact ? `${fact.subject} · ${fact.source === 'ai' ? 'Curriculum-grounded' : 'Curated'}` : 'Syllabus fact of the day'}</p></div>
      </div>
      <blockquote className="desk-fact-quote">{fact ? fact.fact : 'Today’s syllabus fact is being prepared. Check back shortly.'}</blockquote>
      <p className="desk-today-foot"><span className="sr-only">Also delivered to your</span><Link href="/student/notifications">Notification centre <ArrowRight size={14} aria-hidden="true" /></Link></p>
    </article>

    {showSprint && <article className={`desk-today-card desk-sprint${sprint.submitted && sprint.correctCount === sprint.total ? ' desk-sprint-perfect' : ''}`} aria-labelledby="desk-sprint-heading" onPointerMove={trackDeskCardTilt} onPointerLeave={resetDeskCardTilt}>
      <div className="desk-today-head">
        <span className="desk-today-icon desk-today-icon-blue"><Zap size={18} aria-hidden="true" /></span>
        <div><h2 id="desk-sprint-heading">Daily Sprint</h2><p>10 MCQs · {sprint.ready ? sprint.subject : 'Every day'}</p></div>
      </div>
      {sprint.ready ? <>
        <p className="desk-sprint-topic">{sprint.topic}</p>
        {sprint.submitted
          ? <>
            <div className="desk-sprint-completion">
              <div className="desk-sprint-ring" role="img" aria-label={`${sprintPercent}% score`}>
                <svg viewBox="0 0 100 100" aria-hidden="true"><circle className="desk-sprint-ring-track" cx="50" cy="50" r="42" pathLength="100" /><circle className="desk-sprint-ring-value" cx="50" cy="50" r="42" pathLength="100" style={{ '--score-offset': `${100 - sprintPercent}` } as React.CSSProperties} /></svg>
                <span><strong>{sprintPercent}%</strong><small>score</small></span>
              </div>
              <div className="desk-sprint-completion-copy">
                <p className="desk-sprint-result"><Target size={16} aria-hidden="true" /> Complete · {sprint.correctCount ?? 0}/{sprint.total ?? 10}</p>
                {sprint.nextPreview && <p className="desk-sprint-next"><Clock3 size={15} aria-hidden="true" /> Tomorrow: <strong>{sprint.nextPreview.subject}</strong> · {sprint.nextPreview.topic}</p>}
              </div>
            </div>
            <Link className="portal-button portal-button-secondary desk-sprint-link" href="/student/sprint" onClick={() => { if (sprintPercent === 100) celebrateStudentReward({ title: 'Perfect Sprint', detail: 'You scored 100% today.' }) }}>Review answers <ArrowRight size={16} aria-hidden="true" /></Link>
          </>
          : <><p className="desk-sprint-meta"><Star size={15} aria-hidden="true" /> Earn XP and stars for finishing today&apos;s set.</p><Link className="portal-button desk-sprint-link" href="/student/sprint">Start today&apos;s sprint <ArrowRight size={16} aria-hidden="true" /></Link></>}
      </> : <>
        <p className="desk-sprint-topic">A fresh set of 10 MCQs is built for your class each day from the syllabus, textbooks and past exams.</p>
        <Link className="portal-button desk-sprint-link" href="/student/sprint">Open Daily Sprint <ArrowRight size={16} aria-hidden="true" /></Link>
      </>}
    </article>}
  </section>
}
