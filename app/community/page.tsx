import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'
import { StudyCommunity } from '@/components/community/community'
import { communityEnabled, communityMember } from '@/lib/community/server'
import { createClient } from '@/lib/supabase/server'
import { EducatorShell } from '../educator-shell'

export const metadata = { title: 'Study community | shiksha.studio', description: 'Private study discussions for the school community.', robots: { index: false, follow: false } }

export default async function CommunityPage({ searchParams }: { searchParams: Promise<{ thread?: string; view?: string }> }) {
  if (!communityEnabled()) notFound()
  const client = await createClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) redirect('/login')
  const member = await communityMember('teacher', user.id)
  if (!member) notFound()
  const params = await searchParams, target = z.uuid().optional().safeParse(params.thread)
  if (!target.success) notFound()
  return <EducatorShell email={user.email ?? 'Educator'} active="Community" community>
    <div className="page-content"><StudyCommunity key={member.cacheKey} member={member} thread={target.data} view={params.view} /></div>
  </EducatorShell>
}
