import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'
import { CommunityAvailability } from '@/components/community/availability'
import { StudyCommunity } from '@/components/community/community'
import { communityPageAccess } from '@/lib/community/server'
import { communityName } from '@/lib/community/types'
import { getStudentSession } from '@/lib/student-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { StudentPortalHeader } from '../student-portal-header'

export const metadata = { title: `${communityName} | shiksha.studio`, description: 'Private study discussions for the school community.', robots: { index: false, follow: false } }

export default async function StudentCommunityPage({ searchParams }: { searchParams: Promise<{ thread?: string; view?: string }> }) {
  const session = await getStudentSession()
  if (!session) redirect('/student/login')
  const [{ data: student }, access] = await Promise.all([
    createAdminClient().from('students').select('full_name').eq('id', session.studentId).eq('is_active', true).maybeSingle(),
    communityPageAccess('student', session.studentId),
  ])
  if (!student) redirect('/student/login')
  const params = await searchParams, target = z.uuid().optional().safeParse(params.thread)
  if (!target.success) notFound()
  if (access.status !== 'ready' && target.data) notFound()
  return <div className="portal-page profile-page">
    <StudentPortalHeader studentName={student.full_name} current="community" />
    <main id="student-main" tabIndex={-1} className="portal-container profile-container community-container">
      {access.status === 'ready'
        ? <StudyCommunity key={access.member.cacheKey} member={access.member} thread={target.data} view={params.view} privateName={student.full_name} />
        : <CommunityAvailability status={access.status} role="student" />}
    </main>
  </div>
}
