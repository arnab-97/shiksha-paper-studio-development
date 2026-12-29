'use client'

import Image from 'next/image'
import { useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Check, Flame, LoaderCircle, Lock, Medal, Sparkles, Star, Target, Zap } from 'lucide-react'
import { AnimatedNumber, celebrateStudentReward } from '../reward-celebration'
import { BannerScene, ProfileFrameAvatar } from './profile-artwork'
import { useProfileRewardPreview } from './profile-reward-preview'
import { CopyProfileLink } from './profile-links'

type RewardCategory = 'frame' | 'banner' | 'theme'
type RewardRequirement = { label: string; current: number; target: number; met: boolean }
type RewardItem = { id: string; category: RewardCategory; name: string; cost: number; description: string; swatch: string; rarity: 'Standard' | 'Rare' | 'Epic' | 'Prestige'; milestone?: { mode: 'all' | 'any'; checks: RewardRequirement[] } }
type RewardBadge = { id: string; name: string; description: string; icon: string; tier: string; target: number; stars: number; earnedAt: string | null; expiresAt: string | null; wasEarned: boolean; progressLabel: string; progressPercent: number }
type NextUnlock = RewardItem & { starsNeeded: number }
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
  nextUnlock: NextUnlock | null
}

const GROUPS: { category: RewardCategory; label: string; hint: string }[] = [
  { category: 'frame', label: 'Profile frames', hint: 'Wrap your profile picture in a rewarded frame.' },
  { category: 'banner', label: 'Banners', hint: 'Apply an illustrated banner to your profile card.' },
  { category: 'theme', label: 'Study themes', hint: 'Theme your profile and study space.' },
]

const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })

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

function BadgeCard({ badge, studentName, sharePath, featured = false }: { badge: RewardBadge; studentName: string; sharePath?: string; featured?: boolean }) {
  const earned = Boolean(badge.earnedAt)
  return <li
    className={`reward-badge${earned ? ' reward-badge-earned' : ' reward-badge-locked'}${featured ? ' reward-badge-featured' : ''}`}
    data-badge={badge.id}
    data-tier={badge.tier.toLowerCase()}
    onPointerMove={trackMedallionPointer}
    onPointerLeave={resetMedallionPointer}
  >
    <span className="medallion-art" data-badge={badge.id} aria-hidden="true">
      <span className="medallion-rim"><span className="medallion-enamel"><BadgeIcon icon={earned ? badge.icon : 'lock'} /></span></span>
      {!earned && <span className="medallion-progress-ring" style={{ '--badge-progress': `${badge.progressPercent}%` } as React.CSSProperties} />}
      <span className="medallion-glare" />
      <span className="medallion-shimmer" />
      {!earned && <span className="medallion-lock"><Lock size={12} aria-hidden="true" /></span>}
    </span>
    <div className="reward-badge-copy">
      <span className="badge-tier">{badge.tier}</span>
      <strong>{badge.name}{earned && <span className="sr-only"> (earned)</span>}</strong>
      {earned && <bdi className="badge-nameplate">{studentName}</bdi>}
      <p>{badge.description}</p>
      {earned && badge.earnedAt
        ? <div className="badge-validity"><span className="badge-earned-pill"><Check size={13} aria-hidden="true" /> Earned {dateFormat.format(new Date(badge.earnedAt))}</span>{badge.expiresAt && <span>Resets <time dateTime={badge.expiresAt}>{dateFormat.format(new Date(badge.expiresAt))}</time> at midnight IST</span>}</div>
        : <div className="badge-unlock-progress">
            <span><Lock size={12} aria-hidden="true" /> {badge.progressLabel}</span>
            <span className="badge-progress-track" aria-hidden="true"><i style={{ width: `${badge.progressPercent}%` }} /></span>
            {badge.wasEarned && <small>Earned in a previous month</small>}
            <small title={`Earn ${badge.stars} stars when this badge unlocks`}>Unlock payout: +{badge.stars} stars</small>
          </div>}
      {earned && sharePath && <CopyProfileLink key={badge.id} path={`${sharePath}?badge=${badge.id}`} label="Copy badge link" description={`Copy ${badge.name} badge link`} />}
    </div>
  </li>
}

function BadgeShelf({ badges, studentName, sharePath }: { badges: RewardBadge[]; studentName: string; sharePath?: string }) {
  const starter = badges.find(badge => badge.tier === 'Starter')
  return <section className="rewards-badges" aria-labelledby="badge-shelf-heading">
    <div className="rewards-section-heading">
      <div><h3 id="badge-shelf-heading">Badge shelf</h3><p>Share your earned badges with your school roster. Badges are active until the next monthly reset.</p></div>
      <span className="badge-shelf-count">{badges.filter(badge => badge.earnedAt).length} / {badges.length} earned</span>
    </div>
    {starter && <ul className="rewards-badges-featured"><BadgeCard badge={starter} studentName={studentName} sharePath={sharePath} featured /></ul>}
    <ul className="rewards-badge-grid">{badges.filter(badge => badge.tier !== 'Starter').map(badge => <BadgeCard key={badge.id} badge={badge} studentName={studentName} sharePath={sharePath} />)}</ul>
  </section>
}

function RewardArtwork({ item, studentName, avatarUpdatedAt }: { item: RewardItem; studentName: string; avatarUpdatedAt: string | null }) {
  if (item.category === 'frame') return <div className="reward-art-frame" data-item={item.id}>
    <ProfileFrameAvatar frame={item.id} name={studentName} avatarUpdatedAt={avatarUpdatedAt} compact />
  </div>
  if (item.category === 'banner') return <div className="reward-art-banner" aria-hidden="true"><BannerScene id={item.id} /></div>
  const initials = studentName.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase()
  const level = item.id === 'theme-marigold' ? 5 : 2
  return <div className="reward-art-theme" data-item={item.id} data-theme={item.id} aria-hidden="true">
    <div className="theme-mini-top">
      <span className="theme-mini-avatar">{avatarUpdatedAt ? <Image unoptimized src={`/api/student/avatar?v=${encodeURIComponent(avatarUpdatedAt)}`} alt="" width={28} height={28} /> : initials || 'S'}</span>
      <span className="theme-mini-name">{studentName}</span>
      <strong className="theme-mini-level">Lvl {level}</strong>
    </div>
    <div className="theme-mini-progress"><span className="theme-mini-label">Today&apos;s progress <strong>68 XP</strong></span><div className="theme-mini-xp"><span /></div></div>
    <div className="theme-mini-bottom"><span className="theme-mini-badge"><Sparkles size={12} aria-hidden="true" /> Earned badge</span><span className="theme-mini-button">Study now</span></div>
  </div>
}

function milestoneMet(item: RewardItem) {
  if (!item.milestone) return true
  return item.milestone.mode === 'all' ? item.milestone.checks.every(check => check.met) : item.milestone.checks.some(check => check.met)
}

function RewardCard({
  item, owned, equipped, affordable, stars, busy, previewed, studentName, avatarUpdatedAt, onChoose, onPreview,
}: {
  item: RewardItem
  studentName: string
  avatarUpdatedAt: string | null
  owned: boolean
  equipped: boolean
  affordable: boolean
  stars: number
  busy: string | null
  previewed: boolean
  onChoose: (item: RewardItem) => void
  onPreview: (item: RewardItem) => void
}) {
  const remaining = Math.max(0, item.cost - stars)
  const saving = busy === item.id
  const canUnlock = milestoneMet(item)
  const remainingId = `${item.id}-stars-needed`
  return <li className={`reward-item${equipped ? ' reward-item-equipped' : ''}`} data-category={item.category} data-item={item.id} data-rarity={item.rarity.toLowerCase()}>
    <button type="button" className="reward-preview-trigger" data-previewed={previewed} onClick={() => onPreview(item)} aria-pressed={previewed} aria-label={`Preview ${item.name} ${item.category} on your profile`}>
      <RewardArtwork item={item} studentName={studentName} avatarUpdatedAt={avatarUpdatedAt} />
      <span className="reward-item-copy"><span className="reward-rarity" data-rarity={item.rarity.toLowerCase()}>{item.rarity}{item.rarity === 'Prestige' && <Sparkles size={12} aria-hidden="true" />}</span><strong>{item.name}</strong><span className="reward-description">{item.description}</span></span>
    </button>
    {!owned && item.cost > 0 && <div className="reward-unlock-grid">
      <div className="reward-star-progress">
        <span>Stars <strong className="reward-star-ratio">{Math.min(stars, item.cost)} / {item.cost}</strong></span>
        <progress value={Math.min(stars, item.cost)} max={item.cost} aria-label={`${Math.min(stars, item.cost)} of ${item.cost} stars for ${item.name}`} />
      </div>
      {item.milestone && <ul className="reward-milestone-list" aria-label={`${item.rarity} mastery checklist${item.milestone.mode === 'any' ? ', complete either' : ', complete all'}`}>
        {item.milestone.checks.map(check => {
          const label = check.label.includes('Clean 10') ? 'Clean 10 × 3' : check.label.includes('14-day') ? '14-day streak' : check.label.replace('Keep a ', '')
          return <li key={check.label} data-complete={check.met} aria-label={`${check.label}: ${check.current} of ${check.target}`}>
            {check.met ? <Check size={14} aria-hidden="true" /> : <Lock size={13} aria-hidden="true" />}
            <span className="reward-milestone-label" title={check.label}>{label}</span>
            <strong className="reward-milestone-count">{check.current} / {check.target}</strong>
          </li>
        })}
      </ul>}
    </div>}
    <div className="reward-item-action">
      {equipped
        ? <span className="reward-equipped"><span className="reward-equipped-check"><Check size={13} aria-hidden="true" /></span> Equipped</span>
        : owned
          ? <button type="button" className="portal-button portal-button-secondary reward-action-button" disabled={busy !== null} onClick={() => onChoose(item)}>{saving ? <LoaderCircle className="spin" size={15} aria-hidden="true" /> : null}{saving ? 'Saving…' : 'Equip'}</button>
          : <>
            <button
              type="button"
              className="portal-button portal-button-secondary reward-action-button reward-cost-pill"
              disabled={busy !== null || !affordable || !canUnlock}
              onClick={() => onChoose(item)}
              aria-describedby={!affordable ? remainingId : undefined}
              aria-label={`Unlock ${item.name} for ${item.cost} stars${!affordable ? `, ${remaining} more stars needed` : !canUnlock ? ', mastery required' : ''}`}
              title={!canUnlock ? 'Complete the mastery checklist to unlock this prestige reward' : !affordable ? `${remaining} more stars needed` : `Unlock for ${item.cost} stars`}
            >
              {saving ? <LoaderCircle className="spin" size={15} aria-hidden="true" /> : <Star size={15} aria-hidden="true" />}
              {saving ? 'Saving…' : `${item.cost} stars`}
            </button>
            {!affordable && <small className="reward-remaining" id={remainingId}>{remaining} more stars</small>}
            {canUnlock && affordable && <span className="reward-unlock-ready">Ready to unlock</span>}
          </>}
    </div>
  </li>
}

export function RewardsShelf({ initial, studentName, avatarUpdatedAt, view = 'shop', sharePath }: { initial: RewardsProfileData; studentName: string; avatarUpdatedAt: string | null; view?: 'badges' | 'shop'; sharePath?: string }) {
  const [profile, setProfile] = useState(initial)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const { selection, setPreview, setEquipped } = useProfileRewardPreview()
  const equippedId = profile.equipped
  const nextReward = profile.nextUnlock
  const previewTheme = profile.catalog.find(item => item.id === selection.theme)

  function preview(item: RewardItem) {
    setPreview(item.category, item.id, item.name)
  }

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
      setMessage(data.redeemed ? `Unlocked and equipped ${item.name}.` : `${item.name} is equipped.`)
      setEquipped(item.category, item.id)
      celebrateStudentReward({ title: data.redeemed ? 'Cosmetic unlocked' : 'Reward equipped', detail: item.name })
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

  if (view === 'badges') return <section className="profile-card rewards-card rewards-badge-panel" data-theme={selection.theme} aria-label="Badge shelf">
    <div className="rewards-body"><BadgeShelf badges={profile.badges} studentName={studentName} sharePath={sharePath} /></div>
    {message && <p className="rewards-message" role="status">{message}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>

  return <section className="profile-card rewards-card" aria-labelledby="rewards-heading" data-theme={selection.theme}>
    <div className="rewards-body">
      <header className="rewards-head">
        <div>
          <p className="studio-kicker"><Sparkles size={16} aria-hidden="true" /> STUDY REWARDS</p>
          <h2 id="rewards-heading">A little something earned</h2>
          <p>Spend your stars on profile frames, illustrated banners, and a study theme that feels like yours.</p>
        </div>
        <div className="rewards-level" aria-label={`Level ${profile.level}, ${profile.levelXp} of 100 XP toward the next level`}>
          <span>Level</span>
          <strong><AnimatedNumber value={profile.level} /></strong>
          <div className="rewards-level-track" aria-hidden="true"><span style={{ width: `${Math.min(100, profile.levelXp)}%` }} /></div>
          <small>{profile.levelXp} / 100 XP</small>
        </div>
      </header>

      <div className="rewards-balance" aria-label={`Star balance: ${profile.stars} stars${nextReward ? `, ${nextReward.starsNeeded} more stars until ${nextReward.name}` : ''}`}>
        <div className="rewards-balance-total"><span className="rewards-balance-icon"><Star size={18} aria-hidden="true" /></span><span><small>Your star balance</small><strong><AnimatedNumber value={profile.stars} /> <span>stars</span></strong></span></div>
        <p>{nextReward ? nextReward.starsNeeded > 0 ? <><strong>{nextReward.starsNeeded} more stars</strong> for {nextReward.name}</> : !milestoneMet(nextReward) ? <>Complete the milestone for <strong>{nextReward.name}</strong></> : <><strong>{nextReward.name} is ready</strong> to unlock</> : 'You have every reward.'}</p>
      </div>

      <dl className="rewards-stats">
        <div><dt><Sparkles size={15} aria-hidden="true" /> XP</dt><dd><AnimatedNumber value={profile.xp} /></dd></div>
        <div><dt><Flame size={15} aria-hidden="true" /> Current streak</dt><dd><AnimatedNumber value={profile.currentStreak} /> {profile.currentStreak === 1 ? 'day' : 'days'}</dd></div>
        <div><dt><Medal size={15} aria-hidden="true" /> Longest streak</dt><dd><AnimatedNumber value={profile.longestStreak} /> {profile.longestStreak === 1 ? 'day' : 'days'}</dd></div>
      </dl>

      <section className="reward-card-preview" aria-label="Live profile and reward preview" data-theme={selection.theme}>
        <div className="reward-preview-banner" key={selection.banner}><BannerScene id={selection.banner} featured /></div>
        <div className="reward-preview-profile">
          <ProfileFrameAvatar frame={selection.frame} name={studentName} avatarUpdatedAt={avatarUpdatedAt} alt="" compact />
          <div className="reward-preview-copy"><strong>{studentName}</strong><span>Level {profile.level} · {profile.currentStreak}-day streak</span></div>
          {previewTheme && <div className="reward-preview-theme" key={selection.theme}><RewardArtwork item={previewTheme} studentName={studentName} avatarUpdatedAt={avatarUpdatedAt} /></div>}
        </div>
      </section>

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
              previewed={selection[item.category] === item.id}
              studentName={studentName}
              avatarUpdatedAt={avatarUpdatedAt}
              onChoose={itemToChoose => void choose(itemToChoose)}
              onPreview={preview}
            />)}
          </ul>
        </section>)}
      </div>

      {message && <p className="rewards-message" role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  </section>
}
