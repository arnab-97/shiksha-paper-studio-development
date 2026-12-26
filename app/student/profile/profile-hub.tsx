'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { AlertTriangle, Award, BookOpen, Check, Flame, Gift, Lock, Sparkles, Star, Target, TrendingUp } from 'lucide-react'
import { celebrateStudentReward } from '../reward-celebration'
import { StudentProfileSummary, useProfileRewardPreview } from './profile-reward-preview'

type MilestoneCheck = { label: string; current: number; target: number; met: boolean }
type RewardCategory = 'frame' | 'banner' | 'theme'
type RewardItem = { id: string; category: RewardCategory; name: string; cost: number; description: string; swatch: string; rarity: string; milestone?: { mode: 'all' | 'any'; checks: MilestoneCheck[] } }
type BadgeItem = { id: string; name: string; description: string; tier: string; stars: number; earnedAt: string | null; progressLabel: string; progressPercent: number }
type CheckinDay = { date: string; day: number; stars: number; xp: number; status: 'checked' | 'missed' | 'today' | 'upcoming'; isToday: boolean }

export type ProfileHubRewards = {
  xp: number
  stars: number
  level: number
  levelXp: number
  levelXpTarget: number
  currentStreak: number
  longestStreak: number
  checkedInToday: boolean
  checkin: { cycleDay: number; todayStars: number; todayXp: number; nextCycleDay: number; days: CheckinDay[] }
  learning: { currentStreak: number; longestStreak: number; studiedToday: boolean; lastStudyDate: string | null; rewardStars: number; rewardXp: number }
  equipped: Record<RewardCategory, string>
  owned: string[]
  badges: BadgeItem[]
  catalog: RewardItem[]
  nextUnlock: (RewardItem & { starsNeeded: number }) | null
}

export type ProfileHubTask = { id: string; title: string; subject: string; topics: string[]; targetDate: string | null; completed: boolean; completedAt: string | null }
export type ProfileHubFact = { subject: string; fact: string; source: string } | null
export type ProfileHubNotice = { id: string; kind: string; title: string; body: string; link_href: string | null; read_at: string | null; created_at: string }

const CATEGORY_LABEL: Record<RewardCategory, string> = { frame: 'Avatar frame', banner: 'Profile banner', theme: 'Portal theme' }
const CATEGORY_ORDER: RewardCategory[] = ['frame', 'banner', 'theme']
const DEFAULT_BY_CATEGORY: Record<RewardCategory, string> = { frame: 'frame-slate', banner: 'banner-none', theme: 'theme-slate' }

const noticeLabels: Record<string, { label: string; icon: 'gift' | 'award' | 'trend' | 'book' | 'spark' | 'alert' }> = {
  reward_earned: { label: 'Reward earned', icon: 'gift' },
  achievement_unlocked: { label: 'Achievement unlocked', icon: 'award' },
  level_up: { label: 'Level up', icon: 'trend' },
  storybook_published: { label: 'Storybook published', icon: 'book' },
  daily_syllabus_fact: { label: 'Daily fact', icon: 'spark' },
  missed_exam_alert: { label: 'Missed exam', icon: 'alert' },
}

const noticeTime = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
const taskDateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })

function NoticeIcon({ icon }: { icon: string }) {
  if (icon === 'award') return <Award size={16} aria-hidden="true" />
  if (icon === 'trend') return <TrendingUp size={16} aria-hidden="true" />
  if (icon === 'book') return <BookOpen size={16} aria-hidden="true" />
  if (icon === 'spark') return <Sparkles size={16} aria-hidden="true" />
  if (icon === 'alert') return <AlertTriangle size={16} aria-hidden="true" />
  return <Gift size={16} aria-hidden="true" />
}

async function postJson(url: string, body?: unknown) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.error || 'Something went wrong. Please try again.')
  return payload
}

function dayCount(value: number) {
  return `${value} ${value === 1 ? 'day' : 'days'}`
}

function formatTaskDate(value: string | null) {
  if (!value) return null
  const parsed = new Date(`${value}T00:00:00+05:30`)
  return Number.isNaN(parsed.getTime()) ? null : taskDateFormat.format(parsed)
}

export function ProfileHub({ profile: initialProfile, student, tasks: initialTasks, dailyFact, notices, taskTotals }: {
  profile: ProfileHubRewards
  student: { name: string; classLabel: string; studentId: string; avatarUpdatedAt: string | null }
  tasks: ProfileHubTask[]
  dailyFact: ProfileHubFact
  notices: ProfileHubNotice[]
  taskTotals: { total: number; completed: number }
}) {
  const router = useRouter()
  const { setEquipped } = useProfileRewardPreview()
  const [profile, setProfile] = useState(initialProfile)
  const [tasks, setTasks] = useState(initialTasks)
  const [totals, setTotals] = useState(taskTotals)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function run(key: string, action: () => Promise<void>) {
    if (busy) return
    setBusy(key)
    setError('')
    try {
      await action()
      router.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  function handleCheckin() {
    return run('checkin', async () => {
      const result = await postJson('/api/student/checkin')
      if (result.profile) setProfile(result.profile)
      if (!result.alreadyCheckedIn) {
        const detail = [
          ...(result.newBadges ?? []).map((badge: { name: string }) => badge.name),
          ...(result.levelUp && result.level ? [`Level ${result.level}`] : []),
          `+${result.awarded.xp} XP`,
          `+${result.awarded.stars} stars`,
          `Day ${result.checkinDay} of 7`,
        ].join(' · ')
        celebrateStudentReward({ title: result.levelUp ? `Level ${result.level} unlocked` : result.newBadges?.length ? 'Achievement unlocked' : 'Check-in saved', detail })
      }
    })
  }

  function handleStudyToday() {
    return run('study', async () => {
      const result = await postJson('/api/student/study-activity', { kind: 'daily_fact' })
      if (result.profile) setProfile(result.profile)
      if (result.recorded) {
        celebrateStudentReward({
          title: result.levelUp && result.level ? `Level ${result.level} unlocked` : 'Study day saved',
          detail: [...(result.levelUp && result.level ? [`Level ${result.level}`] : []), `+${result.xp_awarded} XP`, `+${result.stars_awarded} stars`, `${result.streak}-day learning streak`].join(' · '),
        })
      }
    })
  }

  function handleChapter(task: ProfileHubTask) {
    return run(`chapter:${task.id}`, async () => {
      const result = await postJson('/api/student/study-activity', { kind: 'chapter', chapterId: task.id })
      if (result.profile) setProfile(result.profile)
      if (result.recorded) {
        setTasks(current => current.map(entry => entry.id === task.id ? { ...entry, completed: true, completedAt: new Date().toISOString() } : entry))
        setTotals(current => ({ total: current.total, completed: Math.min(current.total, current.completed + 1) }))
        celebrateStudentReward({
          title: `${result.chapter_title} complete`,
          detail: [...(result.levelUp && result.level ? [`Level ${result.level}`] : []), `+${result.xp_awarded} XP`, `+${result.stars_awarded} stars`, result.learning_recorded ? `${result.learning_streak}-day learning streak` : null].filter(Boolean).join(' · '),
        })
      }
    })
  }

  function handleItem(item: RewardItem, action: 'equip' | 'unequip' | 'redeem') {
    return run(`item:${item.id}`, async () => {
      const result = await postJson('/api/student/rewards', { itemId: item.id, action })
      if (result.profile) {
        setProfile(result.profile)
        setEquipped(item.category, result.profile.equipped[item.category])
      }
      if (result.redeemed) celebrateStudentReward({ title: `Reward unlocked: ${item.name}`, detail: `${item.cost} stars spent · ${CATEGORY_LABEL[item.category]} equipped` })
    })
  }

  const { checkin, learning } = profile
  const equippedItem = (category: RewardCategory) => profile.catalog.find(item => item.id === profile.equipped[category])

  return <>
    <section className="profile-card profile-summary-card" aria-labelledby="profile-card-title">
      <StudentProfileSummary
        name={student.name}
        classLabel={student.classLabel}
        studentId={student.studentId}
        avatarUpdatedAt={student.avatarUpdatedAt}
        earnedBadges={profile.badges}
        level={profile.level}
        levelXp={profile.levelXp}
        xp={profile.xp}
        stars={profile.stars}
      />
    </section>

    {error && <p className="ph-error" role="alert">{error}</p>}

    <div className="ph-stats" aria-label="Your reward summary">
      <div className="ph-stat"><Star size={16} aria-hidden="true" /><span><strong>{profile.stars}</strong><small>Stars to spend</small></span></div>
      <div className="ph-stat"><Flame size={16} aria-hidden="true" /><span><strong>{dayCount(profile.currentStreak)}</strong><small>Check-in streak</small></span></div>
      <div className="ph-stat"><Sparkles size={16} aria-hidden="true" /><span><strong>{dayCount(learning.currentStreak)}</strong><small>Learning streak</small></span></div>
      <div className="ph-stat"><Target size={16} aria-hidden="true" /><span><strong>{totals.completed} / {totals.total}</strong><small>Chapters done</small></span></div>
    </div>

    <div className="ph-grid">
      <section className="ph-card ph-checkin" aria-labelledby="ph-checkin-title">
        <header className="ph-card-head">
          <div>
            <p className="ph-kicker">Daily check-in</p>
            <h2 id="ph-checkin-title">Seven days, growing rewards</h2>
          </div>
          <span className="ph-chip">{dayCount(profile.currentStreak)} streak</span>
        </header>
        <ol className="ph-days">
          {checkin.days.map(day => <li key={day.date} className={`ph-day ph-day-${day.status}`} aria-current={day.isToday ? 'date' : undefined}>
            <span className="ph-day-top">Day {day.day}</span>
            <span className="ph-day-mark">{day.status === 'checked' ? <Check size={16} aria-hidden="true" /> : day.status === 'missed' ? <Lock size={13} aria-hidden="true" /> : <Star size={15} aria-hidden="true" />}</span>
            <strong>+{day.stars}</strong>
            <small>{day.status === 'checked' ? 'Claimed' : day.status === 'missed' ? 'Missed' : day.status === 'today' ? (profile.checkedInToday ? 'Today' : 'Claim today') : `${day.xp} XP`}</small>
            <span className="sr-only">{day.status === 'checked' ? 'Checked in' : day.status === 'missed' ? 'Not checked in' : day.status === 'today' ? 'Today' : 'Upcoming'}</span>
          </li>)}
        </ol>
        <div className="ph-card-foot">
          <p>{profile.checkedInToday ? 'You are checked in today. Come back tomorrow to keep the streak growing.' : `Check in today to claim +${checkin.todayStars} stars and +${checkin.todayXp} XP on day ${checkin.cycleDay}.`}</p>
          <button type="button" className="portal-button ph-action" disabled={profile.checkedInToday || busy !== null} onClick={handleCheckin}>
            {profile.checkedInToday ? <><Check size={16} aria-hidden="true" /> Checked in today</> : busy === 'checkin' ? 'Saving check-in…' : <><Flame size={16} aria-hidden="true" /> Check in · +{checkin.todayStars} stars</>}
          </button>
        </div>
      </section>

      <section className="ph-card ph-fact" id="study-hub" aria-labelledby="ph-fact-title">
        <header className="ph-card-head">
          <div>
            <p className="ph-kicker">Today&apos;s study hub</p>
            <h2 id="ph-fact-title">{dailyFact ? `Daily fact · ${dailyFact.subject}` : 'Daily fact'}</h2>
          </div>
          <span className="ph-chip ph-chip-soft"><Flame size={14} aria-hidden="true" /> {dayCount(learning.currentStreak)} learning streak</span>
        </header>
        {dailyFact
          ? <p className="ph-fact-text">{dailyFact.fact}</p>
          : <p className="ph-fact-text">Today&apos;s fact is getting ready. You can still mark a study session below or read it on your study desk.</p>}
        <div className="ph-learning-row">
          <div><strong>{learning.studiedToday ? 'Study day recorded' : 'Study for 5 minutes'}</strong><p>A study day keeps your learning streak alive and adds +{learning.rewardStars} stars and +{learning.rewardXp} XP. Longest learning streak: {dayCount(learning.longestStreak)}.</p></div>
          <button type="button" className="portal-button ph-action" disabled={learning.studiedToday || busy !== null} onClick={handleStudyToday}>
            {learning.studiedToday ? <><Check size={16} aria-hidden="true" /> Studied today</> : busy === 'study' ? 'Saving…' : <><Sparkles size={16} aria-hidden="true" /> I studied today · +{learning.rewardStars} stars</>}
          </button>
        </div>
      </section>

      <section className="ph-card ph-tasks" aria-labelledby="ph-tasks-title">
        <header className="ph-card-head">
          <div>
            <p className="ph-kicker">Chapter tasks</p>
            <h2 id="ph-tasks-title">Finish a chapter, earn rewards</h2>
          </div>
          <span className="ph-chip">{totals.completed} / {totals.total} complete</span>
        </header>
        <div className="ph-progress" role="progressbar" aria-valuemin={0} aria-valuemax={Math.max(1, totals.total)} aria-valuenow={totals.completed} aria-label="Chapters completed"><span style={{ width: `${totals.total ? Math.round((totals.completed / totals.total) * 100) : 0}%` }} /></div>
        {tasks.length === 0
          ? <p className="ph-empty">No chapters have been assigned for your class yet. New chapter tasks appear here as soon as your teacher adds them.</p>
          : <ul className="ph-task-list">
            {tasks.map(task => <li key={task.id} className={`ph-task${task.completed ? ' ph-task-done' : ''}`}>
              <span className="ph-task-icon" aria-hidden="true">{task.completed ? <Check size={15} /> : <BookOpen size={15} />}</span>
              <div className="ph-task-copy">
                <strong>{task.title}</strong>
                <small>{task.subject}{task.topics[0] ? ` · ${task.topics[0]}` : ''}{task.targetDate ? ` · by ${formatTaskDate(task.targetDate)}` : ''}</small>
              </div>
              {task.completed
                ? <span className="ph-task-done-label"><Check size={14} aria-hidden="true" /> Done</span>
                : <button type="button" className="ph-mini-button" disabled={busy !== null} onClick={() => handleChapter(task)}>{busy === `chapter:${task.id}` ? 'Saving…' : 'Mark complete'}</button>}
            </li>)}
          </ul>}
        <p className="ph-footnote">Each new chapter adds +20 XP and +15 stars, plus a study day if it is your first today.</p>
      </section>

      <section className="ph-card ph-news" aria-labelledby="ph-news-title">
        <header className="ph-card-head">
          <div>
            <p className="ph-kicker">Latest updates</p>
            <h2 id="ph-news-title">Rewards and reminders</h2>
          </div>
          <Link className="ph-link" href="/student/notifications">View all</Link>
        </header>
        {notices.length === 0
          ? <p className="ph-empty">No updates yet. Check-ins, achievements and teacher updates will appear here.</p>
          : <ul className="ph-news-list">
            {notices.map(notice => {
              const meta = noticeLabels[notice.kind] ?? { label: 'Update', icon: 'spark' }
              const body = <><span className="ph-news-icon" aria-hidden="true"><NoticeIcon icon={meta.icon} /></span><span className="ph-news-copy"><small>{meta.label}</small><strong>{notice.title}</strong><time dateTime={notice.created_at}>{noticeTime.format(new Date(notice.created_at))}</time></span>{!notice.read_at && <span className="ph-news-dot" aria-hidden="true" />}</>
              return <li key={notice.id} className={notice.read_at ? '' : 'ph-news-unread'}>
                {notice.link_href ? <Link className="ph-news-link" href={notice.link_href}>{body}</Link> : <div className="ph-news-link">{body}</div>}
              </li>
            })}
          </ul>}
      </section>
      <section className="ph-card ph-achievements" aria-labelledby="badge-shelf-heading">
        <header className="ph-card-head">
          <div>
            <p className="ph-kicker">Achievements</p>
            <h2 id="badge-shelf-heading">Badges in progress</h2>
          </div>
          <span className="ph-chip">{profile.badges.filter(badge => badge.earnedAt).length} / {profile.badges.length} earned</span>
        </header>
        <ul className="ph-badges">
          {profile.badges.map(badge => <li key={badge.id} className={`ph-badge${badge.earnedAt ? ' ph-badge-earned' : ''}`}>
            <span className="ph-badge-medal" data-tier={badge.tier.toLowerCase()} aria-hidden="true">{badge.earnedAt ? <Award size={15} /> : <Target size={15} />}</span>
            <div className="ph-badge-copy">
              <strong>{badge.name} <small>{badge.tier}</small></strong>
              <p>{badge.earnedAt ? badge.description : badge.progressLabel}</p>
              {!badge.earnedAt && <div className="ph-progress ph-progress-thin"><span style={{ width: `${badge.progressPercent}%` }} /></div>}
            </div>
            <span className="ph-badge-stars">+{badge.stars}</span>
          </li>)}
        </ul>
      </section>

      <section className="ph-card ph-collection" id="rewards" aria-labelledby="ph-collection-title">
        <header className="ph-card-head">
          <div>
            <p className="ph-kicker">Reward showcase</p>
            <h2 id="ph-collection-title">Skins for your student space</h2>
          </div>
          {profile.nextUnlock && <span className="ph-chip ph-chip-soft"><Lock size={13} aria-hidden="true" /> Next: {profile.nextUnlock.name} · {profile.nextUnlock.starsNeeded === 0 ? 'ready to redeem' : `${profile.nextUnlock.starsNeeded} stars away`}</span>}
        </header>
        <div className="ph-equipped-row">
          {CATEGORY_ORDER.map(category => <span key={category} className="ph-equipped-chip"><small>{CATEGORY_LABEL[category]}</small><strong>{equippedItem(category)?.name ?? 'Default'}</strong></span>)}
        </div>
        {CATEGORY_ORDER.map(category => <div key={category} className="ph-collection-group">
          <h3>{CATEGORY_LABEL[category]}</h3>
          <ul className="ph-items">
            {profile.catalog.filter(item => item.category === category).map(item => {
              const owned = profile.owned.includes(item.id)
              const equipped = profile.equipped[category] === item.id
              const isDefault = DEFAULT_BY_CATEGORY[category] === item.id
              const milestoneMet = !item.milestone || (item.milestone.mode === 'all' ? item.milestone.checks.every(check => check.met) : item.milestone.checks.some(check => check.met))
              const affordable = profile.stars >= item.cost
              const canRedeem = !owned && affordable && milestoneMet
              const blockedReason = !owned && !milestoneMet ? item.milestone?.checks.map(check => check.label).join(' + ') : !owned && !affordable ? `Need ${item.cost - profile.stars} more stars` : null
              return <li key={item.id} className={`ph-item${equipped ? ' ph-item-equipped' : ''}${owned ? '' : ' ph-item-locked'}`}>
                <span className="ph-swatch" style={{ background: item.swatch === 'transparent' ? 'repeating-linear-gradient(135deg, #33415a 0 6px, #263248 6px 12px)' : item.swatch }} aria-hidden="true" />
                <div className="ph-item-copy">
                  <strong>{item.name} <small>{item.rarity}</small></strong>
                  <p>{item.description}</p>
                  {blockedReason && <small className="ph-item-blocked"><Lock size={12} aria-hidden="true" /> {blockedReason}</small>}
                </div>
                <div className="ph-item-actions">
                  {equipped && <span className="ph-item-state"><Check size={14} aria-hidden="true" /> Equipped</span>}
                  {equipped && !isDefault && <button type="button" className="ph-mini-button ph-mini-ghost" disabled={busy !== null} onClick={() => handleItem(item, 'unequip')}>Remove</button>}
                  {owned && !equipped && <button type="button" className="ph-mini-button" disabled={busy !== null} onClick={() => handleItem(item, 'equip')}>{busy === `item:${item.id}` ? 'Saving…' : 'Equip'}</button>}
                  {!owned && <button type="button" className="ph-mini-button" disabled={!canRedeem || busy !== null} onClick={() => handleItem(item, 'redeem')}>{busy === `item:${item.id}` ? 'Unlocking…' : <><Star size={13} aria-hidden="true" /> Redeem · {item.cost}</>}</button>}
                </div>
              </li>
            })}
          </ul>
        </div>)}
      </section>

    </div>
  </>
}
