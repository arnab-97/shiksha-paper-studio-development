'use client'

import { useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Check, Flame, LoaderCircle, Lock, Medal, Sparkles, Star, Target, UserRound, Zap } from 'lucide-react'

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

function BadgeIcon({ icon, size = 20 }: { icon: string; size?: number }) {
  if (icon === 'target') return <Target size={size} aria-hidden="true" />
  if (icon === 'zap') return <Zap size={size} aria-hidden="true" />
  if (icon === 'flame') return <Flame size={size} aria-hidden="true" />
  if (icon === 'medal') return <Medal size={size} aria-hidden="true" />
  if (icon === 'lock') return <Lock size={size} aria-hidden="true" />
  return <Sparkles size={size} aria-hidden="true" />
}

function trackMedallionPointer(event: ReactPointerEvent<HTMLLIElement>) {
  if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const cardBounds = event.currentTarget.getBoundingClientRect()
  const medallionBounds = event.currentTarget.querySelector('.medallion-art')?.getBoundingClientRect()
  const cardX = (event.clientX - cardBounds.left) / cardBounds.width
  const cardY = (event.clientY - cardBounds.top) / cardBounds.height
  const x = medallionBounds ? Math.max(0, Math.min(1, (event.clientX - medallionBounds.left) / medallionBounds.width)) : cardX
  const y = medallionBounds ? Math.max(0, Math.min(1, (event.clientY - medallionBounds.top) / medallionBounds.height)) : cardY
  event.currentTarget.style.setProperty('--pointer-x', `${cardX * 100}%`)
  event.currentTarget.style.setProperty('--pointer-y', `${cardY * 100}%`)
  event.currentTarget.style.setProperty('--glare-x', `${x * 100}%`)
  event.currentTarget.style.setProperty('--glare-y', `${y * 100}%`)
  event.currentTarget.style.setProperty('--badge-tilt-x', `${(x - 0.5) * 12}deg`)
  event.currentTarget.style.setProperty('--badge-tilt-y', `${(0.5 - y) * 12}deg`)
}

function resetMedallionPointer(event: ReactPointerEvent<HTMLLIElement>) {
  event.currentTarget.style.removeProperty('--pointer-x')
  event.currentTarget.style.removeProperty('--pointer-y')
  event.currentTarget.style.removeProperty('--glare-x')
  event.currentTarget.style.removeProperty('--glare-y')
  event.currentTarget.style.removeProperty('--badge-tilt-x')
  event.currentTarget.style.removeProperty('--badge-tilt-y')
}

function BadgeShelf({ badges, currentStreak }: { badges: RewardBadge[]; currentStreak: number }) {
  return <section className="rewards-badges" aria-labelledby="badge-shelf-heading">
    <div className="rewards-section-heading">
      <div><h3 id="badge-shelf-heading">Badge shelf</h3><p>Milestones earned along the way.</p></div>
      <span className="badge-shelf-count">{badges.filter(badge => badge.earnedAt).length} / {badges.length} earned</span>
    </div>
    <ul>
      {badges.map(badge => {
        const earned = Boolean(badge.earnedAt)
        const streakProgress = Math.min(currentStreak, 7)
        return <li
          key={badge.id}
          className={`reward-badge${earned ? ' reward-badge-earned' : ' reward-badge-locked'}`}
          data-badge={badge.id}
          onPointerMove={trackMedallionPointer}
          onPointerLeave={resetMedallionPointer}
        >
          <span className="medallion-art" data-badge={badge.id} aria-hidden="true">
            <span className="medallion-rim"><span className="medallion-enamel"><BadgeIcon icon={earned ? badge.icon : 'lock'} /></span></span>
            <span className="medallion-glare" />
            <span className="medallion-shimmer" />
            {!earned && <span className="medallion-lock"><Lock size={12} aria-hidden="true" /></span>}
          </span>
          <div className="reward-badge-copy">
            <strong>{badge.name}{earned && <span className="sr-only"> (earned)</span>}</strong>
            <p>{badge.description}</p>
            {earned && badge.earnedAt
              ? <span className="badge-earned-pill"><Check size={13} aria-hidden="true" /> Earned {dateFormat.format(new Date(badge.earnedAt))}</span>
              : badge.id === 'streak-keeper'
                ? <div className="badge-unlock-progress"><span><Lock size={12} aria-hidden="true" /> {streakProgress} / 7 days</span><span className="badge-progress-track" aria-hidden="true"><i style={{ width: `${(streakProgress / 7) * 100}%` }} /></span></div>
                : <span className="badge-unlock-hint"><Lock size={12} aria-hidden="true" /> 3 strong scores in one subject</span>}
          </div>
        </li>
      })}
    </ul>
  </section>
}

function BannerScene({ id, featured = false }: { id: string; featured?: boolean }) {
  return <div className={`reward-banner-scene${featured ? ' reward-banner-scene-featured' : ''}`} data-banner={id}>
    <span className="banner-artwork" aria-hidden="true">
      <i className="banner-star banner-star-one" /><i className="banner-star banner-star-two" /><i className="banner-star banner-star-three" />
      <i className="banner-crescent" />
      <i className="banner-lamp-glow" />
      <span className="banner-book-spines"><i /><i /><i /><i /><i /></span>
      <i className="banner-sun-glow" />
    </span>
    <span className="banner-scene-copy"><strong>{featured ? 'Your study space' : 'Reward card preview'}</strong><small>{featured ? 'A little progress, every day' : 'Study, streaks & milestones'}</small></span>
    <span className="banner-preview-label">Preview</span>
  </div>
}

function RewardArtwork({ item }: { item: RewardItem }) {
  if (item.category === 'frame') return <div className="reward-art-frame" data-item={item.id} aria-hidden="true">
    <span className="frame-preview-ring" data-item={item.id}>
      <span className="frame-preview-avatar"><UserRound size={24} aria-hidden="true" /></span>
      {item.id === 'frame-forest' && <><i className="frame-leaf frame-leaf-one" /><i className="frame-leaf frame-leaf-two" /></>}
      {item.id === 'frame-gold' && <i className="frame-sparkle frame-sparkle-one" />}
    </span>
  </div>
  if (item.category === 'banner') return <div className="reward-art-banner" aria-hidden="true"><BannerScene id={item.id} /></div>
  return <div className="reward-art-theme" data-item={item.id} aria-hidden="true">
    <div className="theme-mini-top"><i /><i /><i /><span /></div>
    <div className="theme-mini-copy"><span /><i /><i /></div>
    <div className="theme-mini-xp"><span /></div>
    <div className="theme-mini-bottom"><i /><span /></div>
  </div>
}

function RewardCard({
  item, owned, equipped, affordable, stars, busy, onChoose,
}: {
  item: RewardItem
  owned: boolean
  equipped: boolean
  affordable: boolean
  stars: number
  busy: string | null
  onChoose: (item: RewardItem) => void
}) {
  const remaining = Math.max(0, item.cost - stars)
  const saving = busy === item.id
  const remainingId = `${item.id}-stars-needed`
  return <li className={`reward-item${equipped ? ' reward-item-equipped' : ''}`} data-category={item.category} data-item={item.id}>
    <RewardArtwork item={item} />
    <div className="reward-item-copy"><strong>{item.name}</strong><p>{item.description}</p></div>
    <div className="reward-item-action">
      {equipped
        ? <span className="reward-equipped"><span className="reward-equipped-check"><Check size={13} aria-hidden="true" /></span> Equipped</span>
        : owned
          ? <button type="button" className="portal-button portal-button-secondary reward-action-button" disabled={busy !== null} onClick={() => onChoose(item)}>{saving ? <LoaderCircle className="spin" size={15} aria-hidden="true" /> : null}{saving ? 'Saving…' : 'Equip'}</button>
          : <>
            <button
              type="button"
              className="portal-button portal-button-secondary reward-action-button reward-cost-pill"
              disabled={busy !== null || !affordable}
              onClick={() => onChoose(item)}
              aria-describedby={!affordable ? remainingId : undefined}
              aria-label={`Redeem ${item.name} for ${item.cost} stars${affordable ? '' : `, ${remaining} more stars needed`}`}
              title={!affordable ? `${remaining} more stars needed` : `Redeem for ${item.cost} stars`}
            >
              {saving ? <LoaderCircle className="spin" size={15} aria-hidden="true" /> : <Star size={15} aria-hidden="true" />}
              {saving ? 'Saving…' : `${item.cost} stars`}
            </button>
            {!affordable && <small className="reward-remaining" id={remainingId}>{remaining} more stars</small>}
          </>}
    </div>
  </li>
}

export function RewardsShelf({ initial }: { initial: RewardsProfileData }) {
  const [profile, setProfile] = useState(initial)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const equippedId = profile.equipped
  const nextReward = profile.catalog
    .filter(item => !profile.owned.includes(item.id) && item.cost > profile.stars)
    .sort((first, second) => first.cost - second.cost)[0]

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

      <div className="rewards-balance" aria-label={`Star balance: ${profile.stars} stars${nextReward ? `, ${nextReward.cost - profile.stars} more stars until ${nextReward.name}` : ''}`}>
        <div className="rewards-balance-total"><span className="rewards-balance-icon"><Star size={18} aria-hidden="true" /></span><span><small>Your star balance</small><strong>{profile.stars} <span>stars</span></strong></span></div>
        <p>{nextReward ? <><strong>{nextReward.cost - profile.stars} more stars</strong> for {nextReward.name}</> : 'Your next reward is within reach.'}</p>
      </div>

      <dl className="rewards-stats">
        <div><dt><Sparkles size={15} aria-hidden="true" /> XP</dt><dd>{profile.xp}</dd></div>
        <div><dt><Flame size={15} aria-hidden="true" /> Current streak</dt><dd>{profile.currentStreak} {profile.currentStreak === 1 ? 'day' : 'days'}</dd></div>
        <div><dt><Medal size={15} aria-hidden="true" /> Longest streak</dt><dd>{profile.longestStreak} {profile.longestStreak === 1 ? 'day' : 'days'}</dd></div>
      </dl>

      <section className="reward-card-preview" aria-label="Equipped reward card preview">
        <BannerScene id={profile.equipped.banner} featured />
      </section>

      <BadgeShelf badges={profile.badges} currentStreak={profile.currentStreak} />

      <div className="rewards-catalog">
        {GROUPS.map(group => <section key={group.category} className="reward-group" data-category={group.category} aria-labelledby={`reward-group-${group.category}`}>
          <div className="reward-group-head"><div><h3 id={`reward-group-${group.category}`}>{group.label}</h3><p>{group.hint}</p></div><span className="reward-group-count">{profile.catalog.filter(item => item.category === group.category).length} rewards</span></div>
          <ul>
            {profile.catalog.filter(item => item.category === group.category).map(item => <RewardCard
              key={item.id}
              item={item}
              owned={profile.owned.includes(item.id)}
              equipped={equippedFor(item)}
              affordable={profile.stars >= item.cost}
              stars={profile.stars}
              busy={busy}
              onChoose={itemToChoose => void choose(itemToChoose)}
            />)}
          </ul>
        </section>)}
      </div>

      {message && <p className="rewards-message" role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  </section>
}
