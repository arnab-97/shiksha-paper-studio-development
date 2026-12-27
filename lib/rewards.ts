import 'server-only'
import { indiaDate, studentMonth } from '@/lib/portal-time'
import { animatedBanners, animatedFrames, animatedThemes } from '@/lib/student-cosmetics'
import type { createAdminClient } from '@/lib/supabase/admin'

type Admin = ReturnType<typeof createAdminClient>

export type RewardCategory = 'frame' | 'banner' | 'theme'
export type RewardRarity = 'Standard' | 'Rare' | 'Epic' | 'Prestige'
export type RewardRequirement = { label: string; current: number; target: number; met: boolean }
export type RewardMilestone = { mode: 'all' | 'any'; checks: RewardRequirement[] }
export type RewardItem = { id: string; category: RewardCategory; name: string; cost: number; description: string; swatch: string; rarity: RewardRarity; milestone?: RewardMilestone }

export const REWARD_CATALOG: RewardItem[] = [
  { id: 'frame-slate', category: 'frame', name: 'Slate', cost: 0, description: 'A clean satin slate-blue ring for your picture.', swatch: '#5f7391', rarity: 'Standard' },
  { id: 'frame-forest', category: 'frame', name: 'Forest Fern', cost: 25, description: 'An emerald frame with a fern-leaf flourish.', swatch: '#1f5f4a', rarity: 'Rare' },
  { id: 'frame-marigold', category: 'frame', name: 'Marigold', cost: 60, description: 'Layered festival gold with a petal-soft glow.', swatch: '#e2a13b', rarity: 'Epic' },
  { id: 'frame-gold', category: 'frame', name: 'Golden Hour', cost: 200, description: 'A sculpted gold-leaf bezel for a masterful study record.', swatch: '#c9a227', rarity: 'Prestige' },
  { id: 'banner-none', category: 'banner', name: 'No banner', cost: 0, description: 'A calm, minimal profile surface.', swatch: 'transparent', rarity: 'Standard' },
  { id: 'banner-midnight', category: 'banner', name: 'Midnight Study', cost: 30, description: 'A deep-indigo night sky for revision sessions.', swatch: '#1f2a4d', rarity: 'Rare' },
  { id: 'banner-library', category: 'banner', name: 'Library Shelf', cost: 75, description: 'A warm-wood bookshelf with a pool of lamp light.', swatch: '#7a4a2b', rarity: 'Epic' },
  { id: 'banner-sunrise', category: 'banner', name: 'Sunrise Revision', cost: 180, description: 'A layered dawn sky for a consistent study habit.', swatch: '#d9684a', rarity: 'Prestige' },
  { id: 'theme-slate', category: 'theme', name: 'Slate', cost: 0, description: 'The balanced cool blue-slate studio palette.', swatch: '#264ac2', rarity: 'Standard' },
  { id: 'theme-forest', category: 'theme', name: 'Deep Forest', cost: 80, description: 'Calming pine-emerald accents and mint progress.', swatch: '#2f6b52', rarity: 'Epic' },
  { id: 'theme-marigold', category: 'theme', name: 'Marigold', cost: 200, description: 'A gilded amber palette reserved for subject masters.', swatch: '#c98a1e', rarity: 'Prestige' },
]

const animatedRarities = ['Rare', 'Epic', 'Epic', 'Prestige'] as const
for (const [category, items] of [['frame', animatedFrames], ['banner', animatedBanners], ['theme', animatedThemes]] as const) {
  items.forEach(({ id, name, cost, description, swatch }, index) => {
    REWARD_CATALOG.push({ id, name, cost, description, swatch, category, rarity: animatedRarities[index] })
  })
}

export const DEFAULT_OWNED = ['frame-slate', 'banner-none', 'theme-slate'] as const

export const BADGES = [
  { id: 'first-spark', name: 'First Spark', description: 'Check in for the first time.', icon: 'sparkles', tier: 'Starter', target: 1, stars: 15 },
  { id: 'streak-keeper', name: 'Streak Keeper', description: 'Keep a 7-day study streak.', icon: 'flame', tier: 'Bronze', target: 7, stars: 15 },
  { id: 'streak-keeper-silver', name: 'Streak Keeper', description: 'Keep a 14-day study streak.', icon: 'flame', tier: 'Silver', target: 14, stars: 20 },
  { id: 'streak-keeper-gold', name: 'Streak Keeper', description: 'Keep a 30-day study streak.', icon: 'flame', tier: 'Gold', target: 30, stars: 30 },
  { id: 'clean-10', name: 'Clean 10', description: 'Score 10/10 in one Daily Sprint.', icon: 'target', tier: 'Bronze', target: 1, stars: 15 },
  { id: 'clean-10-silver', name: 'Clean 10', description: 'Score 10/10 in three Daily Sprints.', icon: 'target', tier: 'Silver', target: 3, stars: 20 },
  { id: 'clean-10-gold', name: 'Clean 10', description: 'Score 10/10 in ten Daily Sprints.', icon: 'target', tier: 'Gold', target: 10, stars: 30 },
  { id: 'sharp-score', name: 'Sharp Score', description: 'Earn 8 or more in one Daily Sprint.', icon: 'zap', tier: 'Bronze', target: 1, stars: 15 },
  { id: 'sharp-score-silver', name: 'Sharp Score', description: 'Earn 8 or more in five Daily Sprints.', icon: 'zap', tier: 'Silver', target: 5, stars: 20 },
  { id: 'sharp-score-gold', name: 'Sharp Score', description: 'Earn 8 or more in fifteen Daily Sprints.', icon: 'zap', tier: 'Gold', target: 15, stars: 30 },
  { id: 'subject-specialist', name: 'Subject Specialist', description: 'Earn three strong scores in one subject.', icon: 'medal', tier: 'Bronze', target: 3, stars: 15 },
  { id: 'subject-specialist-silver', name: 'Subject Specialist', description: 'Earn ten strong scores in one subject.', icon: 'medal', tier: 'Silver', target: 10, stars: 20 },
  { id: 'subject-specialist-gold', name: 'Subject Specialist', description: 'Earn twenty-five strong scores in one subject.', icon: 'medal', tier: 'Gold', target: 25, stars: 30 },
] as const

export type BadgeId = (typeof BADGES)[number]['id']

export class RewardError extends Error {
  constructor(message: string, readonly status = 400) { super(message) }
}

export type StudentActivityRewardType = 'exam-submitted' | 'exam-strong-score' | 'typing-practice' | 'storybook-complete'

export async function awardStudentActivityReward(admin: Admin, input: { studentId: string; ownerId: string; eventType: StudentActivityRewardType; sourceId: string }) {
  const { data, error } = await admin.rpc('award_student_activity_reward', {
    p_student_id: input.studentId,
    p_owner_id: input.ownerId,
    p_event_type: input.eventType,
    p_source_id: input.sourceId,
  })
  if (error || typeof data !== 'boolean') throw new Error('Activity reward could not be saved.')
  return data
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

type SprintCounts = { sprintCount: number; clean10Count: number; sharpScoreCount: number; subjectSpecialistCount: number; strongestSubject: string | null }

async function getSprintCounts(admin: Admin, studentId: string, period?: ReturnType<typeof studentMonth>): Promise<SprintCounts> {
  const query = admin.from('daily_sprint_attempts').select('set_id,correct_count,total_count').eq('student_id', studentId).eq('status', 'submitted')
  if (period) query.gte('submitted_at', period.startAt).lt('submitted_at', period.nextAt)
  const { data: attempts, error } = await query
  if (error) throw new Error('Study milestones could not be loaded.')
  const rows = attempts ?? []
  const setIds = [...new Set(rows.map(row => row.set_id as string))]
  const { data: sets, error: setError } = setIds.length
    ? await admin.from('daily_sprint_sets').select('id,subject').in('id', setIds)
    : { data: [], error: null }
  if (setError) throw new Error('Study milestones could not be loaded.')
  const subjectBySet = new Map((sets ?? []).map(row => [row.id as string, row.subject as string]))
  const strongBySubject = new Map<string, number>()
  let clean10Count = 0
  let sharpScoreCount = 0
  for (const row of rows) {
    const correct = row.correct_count ?? 0
    if (correct === row.total_count) clean10Count++
    if (correct >= 8) {
      sharpScoreCount++
      const subject = subjectBySet.get(row.set_id as string)
      if (subject) strongBySubject.set(subject, (strongBySubject.get(subject) ?? 0) + 1)
    }
  }
  const strongest = [...strongBySubject.entries()].sort((first, second) => second[1] - first[1])[0]
  return { sprintCount: rows.length, clean10Count, sharpScoreCount, subjectSpecialistCount: strongest?.[1] ?? 0, strongestSubject: strongest?.[0] ?? null }
}

function badgeProgressCount(id: BadgeId, counts: SprintCounts, longestStreak: number, checkedIn: boolean) {
  if (id === 'first-spark') return checkedIn ? 1 : 0
  if (id.startsWith('streak-keeper')) return longestStreak
  if (id.startsWith('clean-10')) return counts.clean10Count
  if (id.startsWith('sharp-score')) return counts.sharpScoreCount
  return counts.subjectSpecialistCount
}

function badgeProgressLabel(id: BadgeId, target: number, current: number, subject: string | null) {
  const progress = Math.min(current, target)
  if (id === 'first-spark') return `${progress} / 1 first check-in`
  if (id.startsWith('streak-keeper')) return `${progress} / ${target} days`
  if (id.startsWith('clean-10')) return `${progress} / ${target} perfect sprints`
  if (id.startsWith('sharp-score')) return `${progress} / ${target} strong scores`
  return `${progress} / ${target} strong scores${subject ? ` in ${subject}` : ' in one subject'}`
}

export async function getRewardsProfile(admin: Admin, studentId: string, ownerId: string) {
  const period = studentMonth()
  const [progress, badgeRows, sprintCounts, monthlyCounts] = await Promise.all([
    ensureProgress(admin, studentId, ownerId),
    admin.from('student_badge_history').select('badge_id,earned_at,month_start').eq('student_id', studentId),
    getSprintCounts(admin, studentId),
    getSprintCounts(admin, studentId, period),
  ])
  if (badgeRows.error) throw new Error('Study badges could not be loaded.')
  const earned = new Map((badgeRows.data ?? []).filter(row => row.month_start === period.start).map(row => [row.badge_id as string, row.earned_at as string]))
  const historic = new Set((badgeRows.data ?? []).map(row => row.badge_id as string))
  const owned = new Set<string>([...DEFAULT_OWNED, ...((progress.owned_items as string[] | null) ?? [])])
  const xp = progress.xp ?? 0
  const longestStreak = progress.longest_streak ?? 0
  const checkedIn = Boolean(progress.last_checkin_date && progress.last_checkin_date >= period.start)
  const badgeList = BADGES.map(badge => {
    const earnedAt = earned.get(badge.id) ?? null
    const current = badgeProgressCount(badge.id, monthlyCounts, checkedIn ? progress.current_streak : 0, checkedIn)
    return { ...badge, earnedAt, expiresAt: earnedAt ? period.nextAt : null, wasEarned: historic.has(badge.id), progressLabel: badgeProgressLabel(badge.id, badge.target, current, monthlyCounts.strongestSubject), progressPercent: Math.min(100, Math.round((current / badge.target) * 100)) }
  })
  const streakBadge = historic.has('streak-keeper')
  const subjectBadge = historic.has('subject-specialist')
  const catalog = REWARD_CATALOG.map(item => {
    let milestone: RewardMilestone | undefined
    if (item.id === 'frame-gold') milestone = { mode: 'any', checks: [
      { label: 'Earn Clean 10 three times', current: Math.min(3, sprintCounts.clean10Count), target: 3, met: sprintCounts.clean10Count >= 3 },
      { label: 'Keep a 14-day streak', current: Math.min(14, longestStreak), target: 14, met: longestStreak >= 14 },
    ] }
    if (item.id === 'banner-sunrise') milestone = { mode: 'all', checks: [
      { label: 'Unlock Streak Keeper', current: Number(streakBadge), target: 1, met: streakBadge },
      { label: 'Complete 10 Daily Sprints', current: Math.min(10, sprintCounts.sprintCount), target: 10, met: sprintCounts.sprintCount >= 10 },
    ] }
    if (item.id === 'theme-marigold') milestone = { mode: 'all', checks: [
      { label: 'Unlock Subject Specialist', current: Number(subjectBadge), target: 1, met: subjectBadge },
      { label: 'Reach Level 5', current: Math.min(5, 1 + Math.floor(xp / 100)), target: 5, met: 1 + Math.floor(xp / 100) >= 5 },
    ] }
    return { ...item, ...(milestone ? { milestone } : {}) }
  })
  const stars = progress.stars ?? 0
  const nextUnlock = catalog.filter(item => !owned.has(item.id)).sort((first, second) => first.cost - second.cost)[0] ?? null
  return {
    xp,
    stars,
    level: 1 + Math.floor(xp / 100),
    levelXp: xp % 100,
    currentStreak: progress.current_streak ?? 0,
    longestStreak,
    lastCheckinDate: progress.last_checkin_date ?? null,
    checkedInToday: progress.last_checkin_date === indiaDate(),
    equipped: { frame: progress.equipped_frame, banner: progress.equipped_banner, theme: progress.equipped_theme },
    owned: [...owned],
    badges: badgeList,
    catalog,
    nextUnlock: nextUnlock ? { ...nextUnlock, starsNeeded: Math.max(0, nextUnlock.cost - stars) } : null,
  }
}

export type RewardsProfile = Awaited<ReturnType<typeof getRewardsProfile>>

async function awardBadges(admin: Admin, studentId: string, ownerId: string, ids: BadgeId[]) {
  if (!ids.length) return []
  const { data, error } = await admin.rpc('award_monthly_student_badges', { p_student: studentId, p_owner: ownerId, p_badges: ids })
  if (error) throw new Error('Study badge could not be saved.')
  const earned = new Map<string, string>((data ?? []).map((row: { badge_id: string; earned_at: string }) => [row.badge_id, row.earned_at]))
  return BADGES.flatMap(badge => {
    const earnedAt = earned.get(badge.id)
    return earnedAt ? [{ ...badge, earnedAt, expiresAt: studentMonth(new Date(earnedAt)).nextAt }] : []
  })
}

export async function dailyCheckIn(admin: Admin, input: { studentId: string; ownerId: string }) {
  const { data, error } = await admin.rpc('record_reward_checkin', { p_student: input.studentId, p_owner: input.ownerId })
  if (error) throw new Error('Check-in could not be saved.')
  const credited = data?.[0] as { streak: number; stars_awarded: number; previous_xp: number } | undefined
  const streak = credited?.streak ?? (await ensureProgress(admin, input.studentId, input.ownerId)).current_streak

  const milestone: BadgeId[] = ['first-spark']
  if (streak >= 7) milestone.push('streak-keeper')
  if (streak >= 14) milestone.push('streak-keeper-silver')
  if (streak >= 30) milestone.push('streak-keeper-gold')
  const newBadges = await awardBadges(admin, input.studentId, input.ownerId, milestone)
  const badgeStars = newBadges.reduce((total, badge) => total + badge.stars, 0)
  const nextProfile = await getRewardsProfile(admin, input.studentId, input.ownerId)
  return { alreadyCheckedIn: !credited, awarded: { xp: credited ? 10 : 0, stars: (credited?.stars_awarded ?? 0) + badgeStars }, newBadges, levelUp: credited ? nextProfile.level > 1 + Math.floor(credited.previous_xp / 100) : false, profile: nextProfile }
}

export async function recordSprintRewards(admin: Admin, input: { studentId: string; ownerId: string; attemptId: string; correctCount: number; total: number }) {
  const { data: previousXp, error } = await admin.rpc('credit_student_sprint_progress', { p_student: input.studentId, p_owner: input.ownerId, p_attempt: input.attemptId })
  if (error) throw new Error('Sprint reward could not be saved.')
  const perfect = input.correctCount === input.total && input.total === 10
  const credited = typeof previousXp === 'number'
  const xpAwarded = credited ? 10 + input.correctCount * 2 + (perfect ? 10 : 0) : 0
  const baseStars = credited ? 2 + (input.correctCount >= 8 ? 3 : 0) + (perfect ? 3 : 0) : 0
  const counts = await getSprintCounts(admin, input.studentId, studentMonth())
  const milestone: BadgeId[] = []
  if (counts.clean10Count >= 1) milestone.push('clean-10')
  if (counts.clean10Count >= 3) milestone.push('clean-10-silver')
  if (counts.clean10Count >= 10) milestone.push('clean-10-gold')
  if (counts.sharpScoreCount >= 1) milestone.push('sharp-score')
  if (counts.sharpScoreCount >= 5) milestone.push('sharp-score-silver')
  if (counts.sharpScoreCount >= 15) milestone.push('sharp-score-gold')
  if (counts.subjectSpecialistCount >= 3) milestone.push('subject-specialist')
  if (counts.subjectSpecialistCount >= 10) milestone.push('subject-specialist-silver')
  if (counts.subjectSpecialistCount >= 25) milestone.push('subject-specialist-gold')
  const newBadges = await awardBadges(admin, input.studentId, input.ownerId, milestone)
  const badgeStars = newBadges.reduce((total, badge) => total + badge.stars, 0)
  return { xpAwarded, starsAwarded: baseStars + badgeStars, newBadges, levelUp: credited && Math.floor((previousXp + xpAwarded) / 100) > Math.floor(previousXp / 100) }
}

export async function redeemReward(admin: Admin, input: { studentId: string; ownerId: string; itemId: string }) {
  const profile = await getRewardsProfile(admin, input.studentId, input.ownerId)
  const item = profile.catalog.find(entry => entry.id === input.itemId)
  if (!item) throw new RewardError('That reward is not available.', 404)
  const owned = new Set<string>(profile.owned)
  const isNew = !owned.has(item.id)
  if (isNew && item.milestone) {
    const milestoneMet = item.milestone.mode === 'all' ? item.milestone.checks.every(check => check.met) : item.milestone.checks.some(check => check.met)
    if (!milestoneMet) throw new RewardError('Complete the mastery milestones before unlocking this prestige reward.', 409)
  }
  if (isNew && profile.stars < item.cost) throw new RewardError(`You need ${item.cost - profile.stars} more stars for this reward.`, 409)
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (isNew) {
    owned.add(item.id)
    update.owned_items = [...owned]
    update.stars = profile.stars - item.cost
  }
  if (item.category === 'frame') update.equipped_frame = item.id
  if (item.category === 'banner') update.equipped_banner = item.id
  if (item.category === 'theme') update.equipped_theme = item.id
  const save = admin.from('student_progress').update(update).eq('student_id', input.studentId).eq('owner_id', input.ownerId)
  if (isNew) save.eq('stars', profile.stars)
  const { data, error } = await save.select('student_id').maybeSingle()
  if (error) throw new Error('Reward could not be saved.')
  if (!data) throw new RewardError('Your rewards changed. Refresh and try again.', 409)
  return { redeemed: isNew, profile: await getRewardsProfile(admin, input.studentId, input.ownerId) }
}
