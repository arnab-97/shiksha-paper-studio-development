import 'server-only'

import type { Classmate } from '@/app/student/classmates/classmate-card'
import { BADGES } from '@/lib/rewards'
import { validStudyTheme } from '@/lib/student-cosmetics'
import { createAdminClient } from '@/lib/supabase/admin'

const badgeDetails = new Map<string, { id: string; name: string; tier: string }>(BADGES.map(({ id, name, tier }) => [id, { id, name, tier }]))
export const classmateUuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i

type ClassmateRow = {
  id: string
  full_name: string
  rank: number
  xp: number
  monthly_xp: number
  monthly_stars: number
  equipped_frame: string | null
  equipped_banner: string | null
  equipped_theme: string | null
  avatar_updated_at: string | null
  badge_ids: string[]
}

function toClassmate(row: ClassmateRow): Classmate {
  return {
    id: row.id, name: row.full_name, rank: row.rank,
    xp: row.monthly_xp, stars: row.monthly_stars, level: 1 + Math.floor(row.xp / 100),
    frame: row.equipped_frame ?? 'frame-slate', banner: row.equipped_banner ?? 'banner-none', theme: validStudyTheme(row.equipped_theme),
    avatar: row.avatar_updated_at ? `/api/student/classmates/${row.id}/avatar?v=${encodeURIComponent(row.avatar_updated_at)}` : null,
    badges: row.badge_ids.flatMap(id => { const badge = badgeDetails.get(id); return badge ? [badge] : [] }),
  }
}

export async function listClassmates(viewerId: string): Promise<Classmate[]> {
  const { data, error } = await createAdminClient().rpc('student_classmates_month', { p_viewer: viewerId }).order('rank').order('full_name').order('id')
  if (error) throw new Error('Classmates could not be loaded.')
  return ((data ?? []) as ClassmateRow[]).map(toClassmate)
}

export async function getClassmate(viewerId: string, peerId: string): Promise<Classmate | null> {
  if (!classmateUuid.test(peerId)) return null
  const { data, error } = await createAdminClient().rpc('student_classmates_month', { p_viewer: viewerId }).eq('id', peerId).maybeSingle()
  if (error) throw new Error('Classmate profile could not be loaded.')
  return data ? toClassmate(data as ClassmateRow) : null
}
