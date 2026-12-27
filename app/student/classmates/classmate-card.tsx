'use client'

import Link from 'next/link'
import { PreviewCard } from '@base-ui/react/preview-card'
import { ArrowUpRight, Medal, Sparkles, Star } from 'lucide-react'
import { BannerScene, ProfileFrameAvatar } from '../profile/profile-artwork'

export type Classmate = {
  id: string
  name: string
  rank: number
  xp: number
  stars: number
  level: number
  frame: string
  banner: string
  theme: string
  avatar: string | null
  badges: { id: string; name: string; tier: string }[]
}

function ClassmateAvatar({ student }: { student: Classmate }) {
  return <ProfileFrameAvatar frame={student.frame} name={student.name} avatarUpdatedAt={null} avatarSrc={student.avatar} compact />
}

function ClassmateBadges({ badges }: { badges: Classmate['badges'] }) {
  return badges.length ? <ul className="classmate-badges" aria-label="Active badges">
    {badges.map(badge => <li key={badge.id} data-tier={badge.tier.toLowerCase()}><Medal size={15} aria-hidden="true" />{badge.tier === 'Starter' ? badge.name : `${badge.name} · ${badge.tier}`}</li>)}
  </ul> : <p className="classmate-no-badges">No active badges this month.</p>
}

function MonthlyStats({ student }: { student: Classmate }) {
  return <dl className="classmate-stats" aria-label="This month’s points">
    <div><dt><Sparkles size={16} aria-hidden="true" /> XP</dt><dd>{student.xp.toLocaleString('en-IN')}</dd></div>
    <div><dt><Star size={16} aria-hidden="true" /> Stars</dt><dd>{student.stars.toLocaleString('en-IN')}</dd></div>
  </dl>
}

function ClassmatePreview({ student }: { student: Classmate }) {
  const href = `/student/profile/${student.id}`
  return <PreviewCard.Root>
    <PreviewCard.Trigger className="classmate-avatar-trigger" href={href} render={<Link href={href} aria-label={`View ${student.name}’s profile`} />}>
      <ClassmateAvatar student={student} />
    </PreviewCard.Trigger>
    <PreviewCard.Portal>
      <PreviewCard.Positioner side="right" sideOffset={8} className="classmate-preview-positioner">
        <PreviewCard.Popup className="classmate-preview student-surface student-space-theme" data-theme={student.theme}>
          <BannerScene id={student.banner} />
          <div className="classmate-preview-content">
            <div className="classmate-preview-heading"><ClassmateAvatar student={student} /><div><strong>{student.name}</strong><p>Level {student.level}</p></div></div>
            <MonthlyStats student={student} />
            <ClassmateBadges badges={student.badges} />
            <Link href={href} className="classmate-profile-link">View profile <ArrowUpRight size={16} aria-hidden="true" /></Link>
          </div>
        </PreviewCard.Popup>
      </PreviewCard.Positioner>
    </PreviewCard.Portal>
  </PreviewCard.Root>
}

export function ClassmateRow({ student, isViewer }: { student: Classmate; isViewer: boolean }) {
  return <li className="classmate-row" data-podium={student.rank <= 3 && student.xp > 0}>
    <span className="classmate-rank" aria-label={`Rank ${student.rank}`}>{student.rank}</span>
    <ClassmatePreview student={student} />
    <div className="classmate-name">
      <Link href={`/student/profile/${student.id}`} className="classmate-profile-link">{student.name}</Link>
      <span>Level {student.level}{isViewer ? ' · You' : ''}</span>
    </div>
    <MonthlyStats student={student} />
    <div className="classmate-row-badges"><ClassmateBadges badges={student.badges} /></div>
  </li>
}

export function ClassmatePublicCard({ student, classLabel }: { student: Classmate; classLabel: string }) {
  return <section className="profile-card classmate-public-card student-space-theme" data-theme={student.theme} aria-labelledby="classmate-name">
    <div className="classmate-public-banner" aria-hidden="true"><BannerScene id={student.banner} /></div>
    <div className="classmate-public-content">
      <div className="classmate-public-heading"><ClassmateAvatar student={student} /><div><p className="studio-kicker">Classmate profile</p><h1 id="classmate-name" className="font-serif">{student.name}</h1><p>{classLabel} · Level {student.level}</p></div></div>
      <MonthlyStats student={student} />
      <section className="classmate-public-badges"><h2>Active badges</h2><ClassmateBadges badges={student.badges} /></section>
    </div>
  </section>
}
