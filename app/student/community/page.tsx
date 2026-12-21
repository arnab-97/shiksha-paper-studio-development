import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'
import { StudyCommunity } from '@/components/community/community'
import { communityEnabled, communityMember } from '@/lib/community/server'
import { getStudentSession } from '@/lib/student-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { StudentPortalHeader } from '../student-portal-header'

export const metadata = { title: 'Study community | shiksha.studio', description: 'Private study discussions for the school community.', robots: { index: false, follow: false } }

export default async function StudentCommunityPage({ searchParams }: { searchParams: Promise<{ thread?: string; view?: string }> }) {
  if (!communityEnabled()) notFound()
  const session = await getStudentSession()
  if (!session) redirect('/student/login')
  const member = await communityMember('student', session.studentId)
  if (!member) notFound()
  const { data: student } = await createAdminClient().from('students').select('full_name').eq('id', session.studentId).eq('is_active', true).maybeSingle()
  if (!student) redirect('/student/login')
  const params = await searchParams, target = z.uuid().optional().safeParse(params.thread)
  if (!target.success) notFound()
  return <div className="portal-page profile-page">
    <StudentPortalHeader studentName={student.full_name} current="community" />
    <main id="student-main" tabIndex={-1} className="portal-container profile-container"><StudyCommunity key={member.cacheKey} member={member} thread={target.data} view={params.view} /></main>
  </div>
}
