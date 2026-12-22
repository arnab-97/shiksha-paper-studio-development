import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'
import { CommunityAvailability } from '@/components/community/availability'
import { StudyCommunity } from '@/components/community/community'
import { communityPageAccess } from '@/lib/community/server'
import { communityName } from '@/lib/community/types'
import { createClient } from '@/lib/supabase/server'
import { EducatorShell } from '../educator-shell'

export const metadata = { title: `${communityName} | shiksha.studio`, description: 'Private study discussions for the school community.', robots: { index: false, follow: false } }

export default async function CommunityPage({ searchParams }: { searchParams: Promise<{ thread?: string; view?: string }> }) {
  const client = await createClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) redirect('/login')
  const params = await searchParams, target = z.uuid().optional().safeParse(params.thread)
  if (!target.success) notFound()
  const access = await communityPageAccess('teacher', user.id)
  if (access.status !== 'ready' && target.data) notFound()
  return <EducatorShell email={user.email ?? 'Educator'} active={communityName} community={access.status === 'ready'}>
    <div className="page-content">
      {access.status === 'ready'
        ? <StudyCommunity key={access.member.cacheKey} member={access.member} thread={target.data} view={params.view} />
        : <CommunityAvailability status={access.status} role="teacher" />}
    </div>
  </EducatorShell>
}
