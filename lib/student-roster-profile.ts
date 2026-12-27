import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { BADGES } from '@/lib/rewards'
import { validStudyTheme } from '@/lib/student-cosmetics'
import { artSchema } from '@/lib/storybook-schema'
import { studentProfileId, studentProfileUsername } from './student-profile-links'

type RosterRow = {
  id: string; name: string; classLevel: string | number; section: string; username: string | null; level: number
  frame: string | null; banner: string | null; theme: string | null; avatarVersion: string | null; badgeIds: string[]
}

export async function getRosterProfile(viewerId: string, segment: string) {
  const id = studentProfileId.test(segment) ? segment : null
  const username = studentProfileUsername.test(segment) ? segment : null
  if (!id && !username) return null
  const { data, error } = await createAdminClient().rpc('student_roster_profile', {
    p_viewer: viewerId, p_student: id, p_username: username,
  })
  if (error) throw error
  if (!data) return null
  const row = data as RosterRow
  return {
    id: row.id, name: row.name, classLevel: row.classLevel, section: row.section,
    username: row.username, level: row.level, frame: row.frame ?? 'frame-slate', banner: row.banner ?? 'banner-none',
    theme: validStudyTheme(row.theme), avatar: row.avatarVersion ? `/api/student/profile/${row.id}/avatar?v=${encodeURIComponent(row.avatarVersion)}` : null,
    badges: BADGES.filter(badge => row.badgeIds.includes(badge.id)),
  }
}

export type RosterProfile = NonNullable<Awaited<ReturnType<typeof getRosterProfile>>>

export async function getProfileUsername(studentId: string) {
  const { data, error } = await createAdminClient().from('student_profile_handles').select('username').eq('student_id', studentId).maybeSingle()
  if (error) throw error
  return data?.username as string | undefined
}

const shelfSize = 6

export async function getProfileBooks(studentId: string, viewer: { owner_id: string }, page = 1) {
  const first = (page - 1) * shelfSize
  const { data, error } = await createAdminClient().from('storybook_books')
    .select('id,published_id,mode,title:published->>title,cover:published->cover,author:students!storybook_books_student_id_fkey!inner(id)')
    .eq('student_id', studentId).eq('published_roster', viewer.owner_id)
    .eq('author.owner_id', viewer.owner_id).eq('author.is_active', true)
    .eq('hidden', false).not('published_id', 'is', null).not('published', 'is', null)
    .order('published_at', { ascending: false }).order('id').range(first, first + shelfSize)
  if (error) return { books: [], hasMore: false, unavailable: true }
  return { books: data.slice(0, shelfSize).map(book => ({
    id: book.id as string, publication: book.published_id as string, title: book.title || 'Untitled story',
    type: book.mode === 'guided' ? 'Guided storybook' : 'Original storybook', cover: artSchema.safeParse(book.cover).data ?? null,
  })), hasMore: data.length > shelfSize, unavailable: false }
}

export type ProfileBooks = Awaited<ReturnType<typeof getProfileBooks>>
