import Image from 'next/image'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, Download, UserRound } from 'lucide-react'
import { DAILY_IMAGE_LIMIT, dailyImageUsage, getActiveCharacterStudent, getStudentAvatarGender, getStudentAvatarUpdatedAt } from '@/lib/student-characters'
import { getRewardsProfile } from '@/lib/rewards'
import { createAdminClient } from '@/lib/supabase/admin'
import { isChristmasSeason } from '../christmas-season'
import { StudentPortalHeader } from '../student-portal-header'
import { AvatarCreator } from './avatar-creator'
import { RewardsShelf } from './rewards-shelf'

export const metadata = {
  title: 'My profile | shiksha.studio',
  description: 'Create an illustrated student avatar or upload a profile picture.',
  robots: { index: false, follow: false },
}

function initialsOf(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase()
}

export default async function StudentProfilePage() {
  const student = await getActiveCharacterStudent()
  if (!student) redirect('/student/login')
  const admin = createAdminClient()
  const [usage, avatarUpdatedAt, gender, account] = await Promise.all([
    dailyImageUsage(student.id), getStudentAvatarUpdatedAt(student.id), getStudentAvatarGender(student.id).catch(() => null),
    admin.from('students').select('owner_id').eq('id', student.id).maybeSingle(),
  ])
  const imagesUsed = usage.data?.images ?? 0
  const ownerId = account.data?.owner_id as string | undefined
  const rewards = ownerId ? await getRewardsProfile(admin, student.id, ownerId).catch(() => null) : null

  return (
    <div className="portal-page profile-page">
      <StudentPortalHeader studentName={student.full_name} current="profile" avatarUpdatedAt={avatarUpdatedAt} />
      <main id="student-main" tabIndex={-1} className="portal-container profile-container">
        <div className="profile-back"><Link href="/student/assessments"><ArrowLeft size={16} aria-hidden="true" /> Back to study desk</Link></div>
        <header className="profile-intro">
          <p className="studio-kicker"><UserRound size={16} aria-hidden="true" /> YOUR STUDENT SPACE</p>
          <h1 className="font-serif text-balance">My <em>profile.</em></h1>
          <p>Your profile picture appears across your student pages. Create an illustrated avatar or upload a picture you already love.</p>
        </header>
        <section className="profile-card" aria-labelledby="profile-card-title">
          <div className="profile-summary">
            <div className="profile-avatar-preview" data-frame={rewards?.equipped.frame ?? 'frame-slate'}>
              {avatarUpdatedAt ? (
                <Image unoptimized src={`/api/student/avatar?v=${encodeURIComponent(avatarUpdatedAt)}`} alt={`${student.full_name}'s profile picture`} width={176} height={176} priority />
              ) : <span aria-hidden="true">{initialsOf(student.full_name)}</span>}
            </div>
            <div className="profile-details">
              <p className="studio-kicker">STUDENT PROFILE</p>
              <h2 id="profile-card-title">{student.full_name}</h2>
              <p>Class {student.class_level} · Section {student.section}</p>
              <p>Student ID: {student.student_id}</p>
              <div className="field-profile-actions">
                <a className="portal-button" href="#avatar-settings">Edit avatar</a>
                {avatarUpdatedAt && <a className="portal-button portal-button-secondary profile-download" href="/api/student/avatar?download=1"><Download size={16} aria-hidden="true" /> Download picture</a>}
              </div>
            </div>
          </div>
          <div className="profile-divider" />
          <section id="avatar-settings" tabIndex={-1} aria-label="Avatar settings">
            <AvatarCreator
              studentName={student.full_name}
              initialGender={gender}
              avatarUpdatedAt={avatarUpdatedAt}
              imagesRemaining={usage.error ? null : Math.max(0, DAILY_IMAGE_LIMIT - imagesUsed)}
              imageLimit={DAILY_IMAGE_LIMIT}
              christmas={isChristmasSeason(new Date())}
            />
          </section>
        </section>
        {rewards && <RewardsShelf initial={{
          xp: rewards.xp, stars: rewards.stars, level: rewards.level, levelXp: rewards.levelXp,
          currentStreak: rewards.currentStreak, longestStreak: rewards.longestStreak, checkedInToday: rewards.checkedInToday,
          equipped: rewards.equipped, owned: rewards.owned, badges: rewards.badges, catalog: rewards.catalog,
        }} />}
      </main>
    </div>
  )
}
