import { revalidatePath } from 'next/cache'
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

  async function saveTeacherName(_previous: { message: string; saved: boolean }, formData: FormData) {
    'use server'
    const supabase = await createClient()
    const { data: { user: teacher } } = await supabase.auth.getUser()
    if (!teacher || teacher.is_anonymous || (await communityPageAccess('teacher', teacher.id)).status !== 'ready') {
      return { message: 'Sign in as an eligible teacher to update your name.', saved: false }
    }
    const submitted = formData.get('displayName')
    const displayName = typeof submitted === 'string' ? submitted.trim() : ''
    if (!displayName || displayName.length > 120 || !/^[\p{L}\p{M} .’'\-]+$/u.test(displayName) || !/\p{L}/u.test(displayName) || displayName.toLowerCase() === teacher.email?.split('@')[0]?.toLowerCase()) {
      return { message: 'Enter a name, not your email address or login username.', saved: false }
    }
    const { error } = await supabase.auth.updateUser({ data: { study_circle_display_name: displayName } })
    if (error) return { message: 'Your name could not be saved. Please try again.', saved: false }
    revalidatePath('/community')
    return { message: 'Your Study Circle name was saved.', saved: true }
  }

  return <EducatorShell email={user.email ?? 'Educator'} active={communityName} community={access.status === 'ready'}>
    <div className="page-content">
      {access.status === 'ready'
        ? <StudyCommunity key={access.member.cacheKey} member={access.member} thread={target.data} view={params.view} saveTeacherName={saveTeacherName} />
        : <CommunityAvailability status={access.status} role="teacher" />}
    </div>
  </EducatorShell>
}
