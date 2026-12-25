'use client'

import { useState } from 'react'
import { Check, Flame, LoaderCircle, Lock, Medal, Sparkles, Star, Target, Zap } from 'lucide-react'

type RewardCategory = 'frame' | 'banner' | 'theme'
type RewardItem = { id: string; category: RewardCategory; name: string; cost: number; description: string; swatch: string }
type RewardBadge = { id: string; name: string; description: string; icon: string; earnedAt: string | null }
export type RewardsProfileData = {
  xp: number
  stars: number
  level: number
  levelXp: number
  currentStreak: number
  longestStreak: number
  checkedInToday: boolean
  equipped: { frame: string; banner: string; theme: string }
  owned: string[]
  badges: RewardBadge[]
  catalog: RewardItem[]
}

const GROUPS: { category: RewardCategory; label: string; hint: string }[] = [
  { category: 'frame', label: 'Profile frames', hint: 'Wrap your profile picture in a rewarded frame.' },
  { category: 'banner', label: 'Banners', hint: 'Add a banner strip to your reward card.' },
  { category: 'theme', label: 'Study themes', hint: 'Change the accent colour of your reward card.' },
]

const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

function BadgeIcon({ icon, size = 18 }: { icon: string; size?: number }) {
  if (icon === 'target') return <Target size={size} aria-hidden="true" />
  if (icon === 'zap') return <Zap size={size} aria-hidden="true" />
  if (icon === 'flame') return <Flame size={size} aria-hidden="true" />
  if (icon === 'medal') return <Medal size={size} aria-hidden="true" />
  return <Sparkles size={size} aria-hidden="true" />
}

export function RewardsShelf({ initial }: { initial: RewardsProfileData }) {
  const [profile, setProfile] = useState(initial)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const equippedId = profile.equipped

  async function choose(item: RewardItem) {
    if (busy) return
    setBusy(item.id)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/student/rewards', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ itemId: item.id }) })
      const data = await response.json().catch(() => null)
      if (!response.ok || !data?.profile) throw new Error(data?.error || 'That reward could not be saved.')
      setProfile(data.profile as RewardsProfileData)
      setMessage(data.redeemed ? `Redeemed and equipped ${item.name}.` : `${item.name} is equipped.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'That reward could not be saved.')
    } finally {
      setBusy(null)
    }
  }

  function equippedFor(item: RewardItem) {
    if (item.category === 'frame') return equippedId.frame === item.id
    if (item.category === 'banner') return equippedId.banner === item.id
    return equippedId.theme === item.id
  }

  return <section className="profile-card rewards-card" aria-labelledby="rewards-heading" data-theme={profile.equipped.theme}>
    <div className="rewards-body">
      <header className="rewards-head">
        <div>
          <p className="studio-kicker"><Sparkles size={16} aria-hidden="true" /> STUDY REWARDS</p>
          <h2 id="rewards-heading">Check-ins, streaks &amp; badges</h2>
          <p>Check in on Study Desk every day and finish Daily Sprints to earn XP, stars and badges. Spend stars on profile frames, banners and study themes.</p>
        </div>
        <div className="rewards-level" aria-label={`Level ${profile.level}, ${profile.levelXp} of 100 XP toward the next level`}>
          <span>Level</span>
          <strong>{profile.level}</strong>
          <div className="rewards-level-track" aria-hidden="true"><span style={{ width: `${Math.min(100, profile.levelXp)}%` }} /></div>
          <small>{profile.levelXp} / 100 XP</small>
        </div>
      </header>

      <dl className="rewards-stats">
        <div><dt><Sparkles size={15} aria-hidden="true" /> XP</dt><dd>{profile.xp}</dd></div>
        <div><dt><Star size={15} aria-hidden="true" /> Stars</dt><dd>{profile.stars}</dd></div>
        <div><dt><Flame size={15} aria-hidden="true" /> Current streak</dt><dd>{profile.currentStreak} {profile.currentStreak === 1 ? 'day' : 'days'}</dd></div>
        <div><dt><Medal size={15} aria-hidden="true" /> Longest streak</dt><dd>{profile.longestStreak} {profile.longestStreak === 1 ? 'day' : 'days'}</dd></div>
      </dl>

      <div className="rewards-banner" data-banner={profile.equipped.banner} aria-hidden="true" />

      <section className="rewards-badges" aria-labelledby="badge-shelf-heading">
        <h3 id="badge-shelf-heading">Badge shelf</h3>
        <ul>
          {profile.badges.map(badge => {
            const earned = Boolean(badge.earnedAt)
            return <li key={badge.id} className={`reward-badge${earned ? ' reward-badge-earned' : ' reward-badge-locked'}`}>
              <span className="reward-badge-icon">{earned ? <BadgeIcon icon={badge.icon} /> : <Lock size={16} aria-hidden="true" />}</span>
              <div>
                <strong>{badge.name}{earned && <span className="sr-only"> (earned)</span>}</strong>
                <p>{badge.description}</p>
                {earned && badge.earnedAt ? <small>Earned {dateFormat.format(new Date(badge.earnedAt))}</small> : <small>Not earned yet</small>}
              </div>
            </li>
          })}
        </ul>
      </section>

      <div className="rewards-catalog">
        {GROUPS.map(group => <section key={group.category} className="reward-group" aria-labelledby={`reward-group-${group.category}`}>
          <div className="reward-group-head"><h3 id={`reward-group-${group.category}`}>{group.label}</h3><p>{group.hint}</p></div>
          <ul>
            {profile.catalog.filter(item => item.category === group.category).map(item => {
              const owned = profile.owned.includes(item.id)
              const equipped = equippedFor(item)
              const affordable = profile.stars >= item.cost
              return <li key={item.id} className={`reward-item${equipped ? ' reward-item-equipped' : ''}`}>
                <span className={`reward-swatch reward-swatch-${item.category}`} style={{ backgroundColor: item.swatch }} aria-hidden="true" />
                <div className="reward-item-copy">
                  <strong>{item.name}</strong>
                  <p>{item.description}</p>
                </div>
                {equipped
                  ? <span className="reward-equipped"><Check size={15} aria-hidden="true" /> Equipped</span>
                  : owned
                    ? <button type="button" className="portal-button portal-button-secondary" disabled={busy !== null} onClick={() => void choose(item)}>{busy === item.id ? 'Saving…' : 'Equip'}</button>
                    : <button type="button" className="portal-button portal-button-secondary" disabled={busy !== null || !affordable} onClick={() => void choose(item)} aria-label={`Redeem ${item.name} for ${item.cost} stars${affordable ? '' : ', not enough stars'}`}>
                      {busy === item.id ? <LoaderCircle className="spin" size={15} aria-hidden="true" /> : <Star size={15} aria-hidden="true" />} {item.cost} stars
                    </button>}
              </li>
            })}
          </ul>
        </section>)}
      </div>

      {message && <p className="rewards-message" role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  </section>
}
