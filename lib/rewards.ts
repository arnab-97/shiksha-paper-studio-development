import 'server-only'
import { indiaDate, shiftDate } from '@/lib/portal-time'
import type { createAdminClient } from '@/lib/supabase/admin'

type Admin = ReturnType<typeof createAdminClient>

export type RewardCategory = 'frame' | 'banner' | 'theme'
export type RewardItem = { id: string; category: RewardCategory; name: string; cost: number; description: string; swatch: string }

export const REWARD_CATALOG: RewardItem[] = [
  { id: 'frame-slate', category: 'frame', name: 'Slate', cost: 0, description: 'A clean slate-blue edge for your picture.', swatch: '#5f7391' },
  { id: 'frame-forest', category: 'frame', name: 'Forest Fern', cost: 40, description: 'Deep forest green with a leaf corner.', swatch: '#1f5f4a' },
  { id: 'frame-marigold', category: 'frame', name: 'Marigold', cost: 70, description: 'Warm festival yellow around your portrait.', swatch: '#e2a13b' },
  { id: 'frame-gold', category: 'frame', name: 'Golden Hour', cost: 120, description: 'A gold-leaf frame for steady top scores.', swatch: '#c9a227' },
  { id: 'banner-none', category: 'banner', name: 'No banner', cost: 0, description: 'Keep your profile header plain.', swatch: 'transparent' },
  { id: 'banner-midnight', category: 'banner', name: 'Midnight Study', cost: 50, description: 'Indigo night sky for late revision sessions.', swatch: '#1f2a4d' },
  { id: 'banner-library', category: 'banner', name: 'Library Shelf', cost: 80, description: 'Warm wood and book spines across your header.', swatch: '#7a4a2b' },
  { id: 'banner-sunrise', category: 'banner', name: 'Sunrise Revision', cost: 110, description: 'Coral dawn stripes for early risers.', swatch: '#d9684a' },
  { id: 'theme-slate', category: 'theme', name: 'Slate', cost: 0, description: 'The default study palette.', swatch: '#264ac2' },
  { id: 'theme-forest', category: 'theme', name: 'Deep Forest', cost: 90, description: 'Calm forest-green accents for your profile.', swatch: '#2f6b52' },
  { id: 'theme-marigold', category: 'theme', name: 'Marigold', cost: 110, description: 'Warm yellow highlights for your profile.', swatch: '#c98a1e' },
]

export const DEFAULT_OWNED = ['frame-slate', 'banner-none', 'theme-slate'] as const

export const BADGES = [
  { id: 'first-spark', name: 'First Spark', description: 'Checked in for the first time.', icon: 'sparkles' },
  { id: 'clean-10', name: 'Clean 10', description: 'Scored 10 out of 10 on a Daily Sprint.', icon: 'target' },
  { id: 'sharp-score', name: 'Sharp Score', description: 'Scored 8 or more out of 10 on a Daily Sprint.', icon: 'zap' },
  { id: 'streak-keeper', name: 'Streak Keeper', description: 'Kept a 7-day study streak.', icon: 'flame' },
  { id: 'subject-specialist', name: 'Subject Specialist', description: 'Scored 8 or more in three Daily Sprints for one subject.', icon: 'medal' },
] as const

export type BadgeId = (typeof BADGES)[number]['id']

export class RewardError extends Error {
  constructor(message: string, readonly status = 400) { super(message) }
}

type ProgressRow = {
  student_id: string
  owner_id: string
  xp: number
  stars: number
  current_streak: number
  longest_streak: number
  last_checkin_date: string | null
  equipped_frame: string
  equipped_banner: string
  equipped_theme: string
  owned_items: string[] | null
  updated_at: string
}

async function ensureProgress(admin: Admin, studentId: string, ownerId: string): Promise<ProgressRow> {
  const { data: existing, error } = await admin.from('student_progress').select('*').eq('student_id', studentId).maybeSingle()
  if (error) throw new Error('Progress could not be loaded.')
  if (existing) return existing as ProgressRow
  await admin.from('student_progress').upsert({ student_id: studentId, owner_id: ownerId }, { onConflict: 'student_id', ignoreDuplicates: true })
  const { data, error: readError } = await admin.from('student_progress').select('*').eq('student_id', studentId).maybeSingle()
  if (readError || !data) throw new Error('Progress could not be loaded.')
  return data as ProgressRow
}

export async function getRewardsProfile(admin: Admin, studentId: string, ownerId: string) {
  const [progress, badgeRows] = await Promise.all([
    ensureProgress(admin, studentId, ownerId),
    admin.from('student_badges').select('badge_id,earned_at').eq('student_id', studentId),
  ])
  const earned = new Map((badgeRows.data ?? []).map(row => [row.badge_id as string, row.earned_at as string]))
  const owned = new Set<string>([...DEFAULT_OWNED, ...((progress.owned_items as string[] | null) ?? [])])
  const xp = progress.xp ?? 0
  return {
    xp,
    stars: progress.stars ?? 0,
    level: 1 + Math.floor(xp / 100),
    levelXp: xp % 100,
    currentStreak: progress.current_streak ?? 0,
    longestStreak: progress.longest_streak ?? 0,
    lastCheckinDate: progress.last_checkin_date ?? null,
    checkedInToday: progress.last_checkin_date === indiaDate(),
    equipped: { frame: progress.equipped_frame, banner: progress.equipped_banner, theme: progress.equipped_theme },
    owned: [...owned],
    badges: BADGES.map(badge => ({ ...badge, earnedAt: earned.get(badge.id) ?? null })),
    catalog: REWARD_CATALOG,
  }
}

export type RewardsProfile = Awaited<ReturnType<typeof getRewardsProfile>>

async function awardBadges(admin: Admin, studentId: string, ids: BadgeId[]) {
  if (!ids.length) return []
  const { data: existing } = await admin.from('student_badges').select('badge_id').eq('student_id', studentId)
  const owned = new Set((existing ?? []).map(row => row.badge_id as string))
  const fresh = ids.filter(id => !owned.has(id))
  if (fresh.length) await admin.from('student_badges').upsert(fresh.map(badgeId => ({ student_id: studentId, badge_id: badgeId })), { onConflict: 'student_id,badge_id', ignoreDuplicates: true })
  return BADGES.filter(badge => fresh.includes(badge.id)).map(badge => ({ ...badge, earnedAt: new Date().toISOString() }))
}

export async function dailyCheckIn(admin: Admin, input: { studentId: string; ownerId: string }) {
  const date = indiaDate()
  const progress = await ensureProgress(admin, input.studentId, input.ownerId)
  const { error } = await admin.from('student_checkins').insert({ student_id: input.studentId, checkin_date: date, xp_awarded: 10 })
  if (error?.code === '23505') return { alreadyCheckedIn: true, awarded: { xp: 0, stars: 0 }, newBadges: [], profile: await getRewardsProfile(admin, input.studentId, input.ownerId) }
  if (error) throw new Error('Check-in could not be saved.')

  const streak = progress.last_checkin_date === date
    ? progress.current_streak
    : progress.last_checkin_date === shiftDate(date, -1) ? progress.current_streak + 1 : 1
  const { error: updateError } = await admin.from('student_progress').update({
    xp: (progress.xp ?? 0) + 10,
    stars: (progress.stars ?? 0) + 1,
    current_streak: streak,
    longest_streak: Math.max(progress.longest_streak ?? 0, streak),
    last_checkin_date: date,
    updated_at: new Date().toISOString(),
  }).eq('student_id', input.studentId)
  if (updateError) throw new Error('Check-in reward could not be saved.')

  const milestone: BadgeId[] = ['first-spark']
  if (streak >= 7) milestone.push('streak-keeper')
  const newBadges = await awardBadges(admin, input.studentId, milestone)
  return { alreadyCheckedIn: false, awarded: { xp: 10, stars: 1 }, newBadges, profile: await getRewardsProfile(admin, input.studentId, input.ownerId) }
}

export async function recordSprintRewards(admin: Admin, input: { studentId: string; ownerId: string; correctCount: number; total: number; subject: string }) {
  const progress = await ensureProgress(admin, input.studentId, input.ownerId)
  const perfect = input.correctCount === input.total && input.total > 0
  const xpAwarded = 10 + input.correctCount * 2 + (perfect ? 10 : 0)
  const starsAwarded = Math.max(1, Math.floor(input.correctCount / 2)) + (perfect ? 5 : 0)
  const { error } = await admin.from('student_progress').update({
    xp: (progress.xp ?? 0) + xpAwarded,
    stars: (progress.stars ?? 0) + starsAwarded,
    updated_at: new Date().toISOString(),
  }).eq('student_id', input.studentId)
  if (error) throw new Error('Sprint reward could not be saved.')

  const milestone: BadgeId[] = []
  if (perfect) milestone.push('clean-10')
  if (input.correctCount >= 8) milestone.push('sharp-score')
  if (input.correctCount >= 8) {
    const { data: attempts } = await admin.from('daily_sprint_attempts').select('set_id').eq('student_id', input.studentId).eq('status', 'submitted').gte('correct_count', 8)
    const setIds = [...new Set((attempts ?? []).map(row => row.set_id as string))]
    if (setIds.length) {
      const { data: sets } = await admin.from('daily_sprint_sets').select('id,subject').in('id', setIds)
      if ((sets ?? []).filter(row => row.subject === input.subject).length >= 3) milestone.push('subject-specialist')
    }
  }
  const newBadges = await awardBadges(admin, input.studentId, milestone)
  return { xpAwarded, starsAwarded, newBadges }
}

export async function redeemReward(admin: Admin, input: { studentId: string; ownerId: string; itemId: string }) {
  const item = REWARD_CATALOG.find(entry => entry.id === input.itemId)
  if (!item) throw new RewardError('That reward is not available.', 404)
  const progress = await ensureProgress(admin, input.studentId, input.ownerId)
  const owned = new Set<string>([...DEFAULT_OWNED, ...((progress.owned_items as string[] | null) ?? [])])
  const isNew = !owned.has(item.id)
  if (isNew && (progress.stars ?? 0) < item.cost) throw new RewardError(`You need ${item.cost - (progress.stars ?? 0)} more stars for this reward.`, 409)
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (isNew) {
    owned.add(item.id)
    update.owned_items = [...owned]
    update.stars = (progress.stars ?? 0) - item.cost
  }
  if (item.category === 'frame') update.equipped_frame = item.id
  if (item.category === 'banner') update.equipped_banner = item.id
  if (item.category === 'theme') update.equipped_theme = item.id
  const { error } = await admin.from('student_progress').update(update).eq('student_id', input.studentId)
  if (error) throw new Error('Reward could not be saved.')
  return { redeemed: isNew, profile: await getRewardsProfile(admin, input.studentId, input.ownerId) }
}
