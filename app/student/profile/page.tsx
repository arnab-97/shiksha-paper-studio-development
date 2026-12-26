import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, UserRound } from 'lucide-react'
import { DAILY_IMAGE_LIMIT, dailyImageUsage, getActiveCharacterStudent, getStudentAvatarGender, getStudentAvatarUpdatedAt } from '@/lib/student-characters'
import { getRewardsProfile, getStudentChapterTasks, type ChapterTask, type RewardsProfile } from '@/lib/rewards'
import { ensureDailyFact, listPortalNotifications, type PortalNotification } from '@/lib/portal-notifications'
import { createAdminClient } from '@/lib/supabase/admin'
import { isChristmasSeason } from '../christmas-season'
import { StudentPortalHeader } from '../student-portal-header'
import { AvatarCreator } from './avatar-creator'
import { ProfileRewardPreviewProvider } from './profile-reward-preview'
import { ProfileHub } from './profile-hub'
import { StudentRewardCelebration } from '../reward-celebration'

export const metadata = {
  title: 'My profile and rewards | shiksha.studio',
  description: 'Your student profile, daily streak, chapter tasks, badges and reward collection in one study hub.',
  robots: { index: false, follow: false },
}

export default async function StudentProfilePage() {
  const student = await getActiveCharacterStudent()
  if (!student) redirect('/student/login')
  const admin = createAdminClient()
  const [usage, avatarUpdatedAt, gender, account] = await Promise.all([
    dailyImageUsage(student.id), getStudentAvatarUpdatedAt(student.id), getStudentAvatarGender(student.id).catch(() => null),
    admin.from('students').select('owner_id,class_level').eq('id', student.id).maybeSingle(),
  ])
  const imagesUsed = usage.data?.images ?? 0
  const ownerId = account.data?.owner_id as string | undefined
  const classLevel = (account.data?.class_level ?? student.class_level) as number

  let rewards: RewardsProfile | null = null
  let taskBoard: { total: number; completed: number; tasks: ChapterTask[] } = { total: 0, completed: 0, tasks: [] }
  let dailyFact: { subject: string; fact: string; source: string } | null = null
  let notices: PortalNotification[] = []
  if (ownerId) {
    const [profileResult, taskResult, factResult, noticeResult] = await Promise.all([
      getRewardsProfile(admin, student.id, ownerId).catch(() => null),
      getStudentChapterTasks(admin, { studentId: student.id, ownerId, classLevel }).catch(() => null),
      ensureDailyFact(admin, { ownerId, classLevel, studentId: student.id }).catch(() => null),
      listPortalNotifications(admin, student.id, 4).catch(() => []),
    ])
    rewards = profileResult
    if (taskResult) taskBoard = taskResult
    dailyFact = factResult ? { subject: factResult.subject, fact: factResult.fact, source: factResult.source } : null
    notices = noticeResult
  }

  const initial = rewards?.equipped ?? { frame: 'frame-slate', banner: 'banner-none', theme: 'theme-slate' }
  const rewardsUnavailable = <section className="profile-card ph-unavailable"><h2>Rewards are temporarily unavailable</h2><p>Your avatar studio is ready. Please return to rewards in a little while.</p></section>
  const avatarPanel = <AvatarCreator studentName={student.full_name} initialGender={gender} avatarUpdatedAt={avatarUpdatedAt} imagesRemaining={usage.error ? null : Math.max(0, DAILY_IMAGE_LIMIT - imagesUsed)} imageLimit={DAILY_IMAGE_LIMIT} christmas={isChristmasSeason(new Date())} />

  return <ProfileRewardPreviewProvider initial={initial}>
    <div className="portal-page profile-page">
      <StudentPortalHeader studentName={student.full_name} current="profile" avatarUpdatedAt={avatarUpdatedAt} equippedFrame={initial.frame} equippedTheme={initial.theme} />
      <main id="student-main" tabIndex={-1} className="portal-container profile-container">
        <div className="profile-back"><Link href="/student/assessments"><ArrowLeft size={16} aria-hidden="true" /> Back to study desk</Link></div>
        <header className="profile-intro">
          <p className="studio-kicker"><UserRound size={16} aria-hidden="true" /> YOUR STUDENT SPACE</p>
          <h1 className="font-serif text-balance">My <em>profile.</em></h1>
          <p>Check in, plan your study day, finish chapters and spend your stars on a profile that feels like you.</p>
        </header>
        {rewards
          ? <ProfileHub
            profile={rewards}
            student={{ name: student.full_name, classLabel: `Class ${student.class_level} · Section ${student.section}`, studentId: student.student_id, avatarUpdatedAt }}
            tasks={taskBoard.tasks}
            taskTotals={{ total: taskBoard.total, completed: taskBoard.completed }}
            dailyFact={dailyFact ? { subject: dailyFact.subject, fact: dailyFact.fact, source: dailyFact.source } : null}
            notices={notices}
          />
          : rewardsUnavailable}
        <section id="avatar-settings" tabIndex={-1} className="profile-card ph-avatar-card" aria-label="Avatar studio">
          {avatarPanel}
        </section>
        <StudentRewardCelebration />
      </main>
    </div>
  </ProfileRewardPreviewProvider>
}
