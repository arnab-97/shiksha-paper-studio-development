import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, UserRound } from 'lucide-react'
import { DAILY_IMAGE_LIMIT, dailyImageUsage, getActiveCharacterStudent, getStudentAvatarGender, getStudentAvatarUpdatedAt } from '@/lib/student-characters'
import { getRewardsProfile } from '@/lib/rewards'
import { createAdminClient } from '@/lib/supabase/admin'
import { isChristmasSeason } from '../christmas-season'
import { StudentPortalHeader } from '../student-portal-header'
import { AvatarCreator } from './avatar-creator'
import { RewardsShelf } from './rewards-shelf'
import { ProfileRewardPreviewProvider, StudentProfileSummary } from './profile-reward-preview'
import { ProfileTabs } from './profile-tabs'
import { StudentRewardCelebration } from '../reward-celebration'
import { getProfileBooks, getProfileUsername } from '@/lib/student-roster-profile'
import { studentProfilePath } from '@/lib/student-profile-links'
import { ProfileUsername } from './profile-links'
import { ProfileBookshelf } from './profile-showcase'

export const metadata = {
  title: 'My profile | shiksha.studio',
  description: 'Customize your student profile, share badges, and showcase published books.',
  robots: { index: false, follow: false },
}

export default async function StudentProfilePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams
  const activeTab = tab === 'badges' ? 'badges' : 'avatar'
  const student = await getActiveCharacterStudent()
  if (!student) redirect('/student/login')
  const admin = createAdminClient()
  const [usage, avatarUpdatedAt, gender, account] = await Promise.all([
    dailyImageUsage(student.id), getStudentAvatarUpdatedAt(student.id), getStudentAvatarGender(student.id).catch(() => null),
    admin.from('students').select('owner_id').eq('id', student.id).maybeSingle(),
  ])
  const imagesUsed = usage.data?.images ?? 0
  const ownerId = account.data?.owner_id as string | undefined
  const [rewards, username, shelf] = await Promise.all([
    ownerId ? getRewardsProfile(admin, student.id, ownerId).catch(() => null) : null,
    getProfileUsername(student.id).catch(() => undefined),
    ownerId ? getProfileBooks(student.id, { owner_id: ownerId }) : null,
  ])
  const initial = rewards?.equipped ?? { frame: 'frame-slate', banner: 'banner-none', theme: 'theme-slate' }
  const rewardsData = rewards ? {
    xp: rewards.xp, stars: rewards.stars, level: rewards.level, levelXp: rewards.levelXp,
    currentStreak: rewards.currentStreak, longestStreak: rewards.longestStreak, checkedInToday: rewards.checkedInToday,
    equipped: rewards.equipped, owned: rewards.owned, badges: rewards.badges, catalog: rewards.catalog, nextUnlock: rewards.nextUnlock,
  } : null
  const earnedBadgeCount = rewardsData?.badges.filter(badge => badge.earnedAt).length ?? 0
  const badgeCount = `${earnedBadgeCount}/${rewardsData?.badges.length ?? 0}`
  const avatarPanel = <section id="avatar-settings" tabIndex={-1} aria-label="Avatar settings">
    <AvatarCreator studentName={student.full_name} initialGender={gender} avatarUpdatedAt={avatarUpdatedAt} imagesRemaining={usage.error ? null : Math.max(0, DAILY_IMAGE_LIMIT - imagesUsed)} imageLimit={DAILY_IMAGE_LIMIT} christmas={isChristmasSeason(new Date())} />
  </section>
  const rewardsUnavailable = <section className="profile-card profile-rewards-unavailable"><h2>Rewards are temporarily unavailable</h2><p>Your avatar studio is ready. Please return to rewards in a little while.</p></section>
  const badgesPanel = rewardsData ? <RewardsShelf initial={rewardsData} studentName={student.full_name} avatarUpdatedAt={avatarUpdatedAt} view="badges" sharePath={studentProfilePath(student.id)} /> : rewardsUnavailable
  const shopPanel = rewardsData ? <RewardsShelf initial={rewardsData} studentName={student.full_name} avatarUpdatedAt={avatarUpdatedAt} view="shop" /> : rewardsUnavailable

  return <ProfileRewardPreviewProvider initial={initial}>
    <div className="portal-page profile-page">
      <StudentPortalHeader studentName={student.full_name} current={activeTab === 'badges' ? 'badges' : 'profile'} avatarUpdatedAt={avatarUpdatedAt} equippedFrame={initial.frame} equippedTheme={initial.theme} />
      <main id="student-main" tabIndex={-1} className="portal-container profile-container">
        <div className="profile-back"><Link href="/student/assessments"><ArrowLeft size={16} aria-hidden="true" /> Back to study desk</Link></div>
        <header className="profile-intro">
          <p className="studio-kicker"><UserRound size={16} aria-hidden="true" /> YOUR STUDENT SPACE</p>
          <h1 className="font-serif text-balance">My <em>profile.</em></h1>
          <p>Make your study space your own. Customize your look and share your achievements and published stories with your school roster.</p>
        </header>
        <section className="profile-card profile-summary-card" aria-labelledby="profile-card-title">
          <StudentProfileSummary
            name={student.full_name}
            classLabel={`Class ${student.class_level} · Section ${student.section}`}
            studentId={student.student_id}
            avatarUpdatedAt={avatarUpdatedAt}
            earnedBadges={rewards?.badges ?? []}
            level={rewards?.level ?? 1}
            levelXp={rewards?.levelXp ?? 0}
            xp={rewards?.xp ?? 0}
            stars={rewards?.stars ?? 0}
          />
        </section>
        <ProfileUsername id={student.id} username={username ?? null} />
        <ProfileTabs key={activeTab} initialTab={activeTab} badgeCount={badgeCount} avatar={avatarPanel} badges={badgesPanel} rewards={shopPanel} />
        {shelf && <ProfileBookshelf shelf={shelf} path={studentProfilePath(student.id)} />}
        <StudentRewardCelebration />
      </main>
    </div>
  </ProfileRewardPreviewProvider>
}
