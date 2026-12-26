import 'server-only'
import { indiaDate, shiftDate } from '@/lib/portal-time'
import { createStudentNotification } from '@/lib/portal-notifications'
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

export const DEFAULT_OWNED = ['frame-slate', 'banner-none', 'theme-slate'] as const

const DEFAULT_EQUIPPED: Record<RewardCategory, string> = { frame: 'frame-slate', banner: 'banner-none', theme: 'theme-slate' }
const EQUIPPED_COLUMN: Record<RewardCategory, 'equipped_frame' | 'equipped_banner' | 'equipped_theme'> = { frame: 'equipped_frame', banner: 'equipped_banner', theme: 'equipped_theme' }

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

export const CHECKIN_CYCLE_DAYS = 7
export const CHECKIN_REWARDS = [
  { day: 1, stars: 4, xp: 10 },
  { day: 2, stars: 5, xp: 12 },
  { day: 3, stars: 6, xp: 14 },
  { day: 4, stars: 8, xp: 16 },
  { day: 5, stars: 10, xp: 18 },
  { day: 6, stars: 12, xp: 20 },
  { day: 7, stars: 20, xp: 30 },
] as const

export const STUDY_DAY_REWARD = { stars: 5, xp: 8 } as const
export const CHAPTER_REWARD = { stars: 15, xp: 20 } as const
const LEVEL_XP = 100

export type CheckinDayStatus = 'checked' | 'missed' | 'today' | 'upcoming'
export type CheckinDay = { date: string; day: number; stars: number; xp: number; status: CheckinDayStatus; isToday: boolean }

export type ChapterTask = { id: string; title: string; subject: string; topics: string[]; targetDate: string | null; completed: boolean; completedAt: string | null }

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
  learning_current_streak: number | null
  learning_longest_streak: number | null
  last_learning_date: string | null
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

async function getSprintCounts(admin: Admin, studentId: string): Promise<SprintCounts> {
  const { data: attempts, error } = await admin.from('daily_sprint_attempts').select('set_id,correct_count,total_count,status').eq('student_id', studentId).eq('status', 'submitted')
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

function levelFromXp(xp: number) {
  return 1 + Math.floor(xp / LEVEL_XP)
}

function checkinCycleDay(streak: number) {
  return ((Math.max(1, streak) - 1) % CHECKIN_CYCLE_DAYS) + 1
}

export async function getRewardsProfile(admin: Admin, studentId: string, ownerId: string) {
  const today = indiaDate()
  const progress = await ensureProgress(admin, studentId, ownerId)
  const checkedInToday = progress.last_checkin_date === today
  const currentStreak = progress.current_streak ?? 0
  const liveStreak = progress.last_checkin_date === today || progress.last_checkin_date === shiftDate(today, -1) ? currentStreak : 0
  const cycleDay = checkedInToday ? checkinCycleDay(liveStreak) : checkinCycleDay(liveStreak + 1)
  const cycleStart = shiftDate(today, -(cycleDay - 1))
  const cycleEnd = shiftDate(cycleStart, CHECKIN_CYCLE_DAYS - 1)

  const [badgeRows, sprintCounts, checkinRows] = await Promise.all([
    admin.from('student_badges').select('badge_id,earned_at').eq('student_id', studentId),
    getSprintCounts(admin, studentId),
    admin.from('student_checkins').select('checkin_date').eq('student_id', studentId).gte('checkin_date', cycleStart).lte('checkin_date', cycleEnd),
  ])
  if (badgeRows.error) throw new Error('Study badges could not be loaded.')
  if (checkinRows.error) throw new Error('Check-in calendar could not be loaded.')

  const checkedDates = new Set((checkinRows.data ?? []).map(row => row.checkin_date as string))
  const checkinDays: CheckinDay[] = CHECKIN_REWARDS.map((reward, index) => {
    const date = shiftDate(cycleStart, index)
    const isToday = date === today
    const status: CheckinDayStatus = checkedDates.has(date) ? 'checked' : isToday ? 'today' : date < today ? 'missed' : 'upcoming'
    return { date, day: reward.day, stars: reward.stars, xp: reward.xp, status, isToday }
  })
  const todayReward = CHECKIN_REWARDS[cycleDay - 1]
  const todayMissed = !checkedInToday && todayReward !== undefined && cycleDay <= CHECKIN_CYCLE_DAYS

  const earned = new Map((badgeRows.data ?? []).map(row => [row.badge_id as string, row.earned_at as string]))
  const owned = new Set<string>([...DEFAULT_OWNED, ...((progress.owned_items as string[] | null) ?? [])])
  const xp = progress.xp ?? 0
  const longestStreak = progress.longest_streak ?? 0
  const checkedIn = Boolean(progress.last_checkin_date)
  const badgeList = BADGES.map(badge => {
    const current = badgeProgressCount(badge.id, sprintCounts, longestStreak, checkedIn)
    return { ...badge, earnedAt: earned.get(badge.id) ?? null, progressLabel: badgeProgressLabel(badge.id, badge.target, current, sprintCounts.strongestSubject), progressPercent: Math.min(100, Math.round((current / badge.target) * 100)) }
  })
  const streakBadge = earned.has('streak-keeper')
  const subjectBadge = earned.has('subject-specialist')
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
      { label: 'Reach Level 5', current: Math.min(5, levelFromXp(xp)), target: 5, met: levelFromXp(xp) >= 5 },
    ] }
    return { ...item, ...(milestone ? { milestone } : {}) }
  })
  const stars = progress.stars ?? 0
  const nextUnlock = catalog.filter(item => !owned.has(item.id)).sort((first, second) => first.cost - second.cost)[0] ?? null

  const learningLast = progress.last_learning_date
  const learningAlive = learningLast === today || learningLast === shiftDate(today, -1)
  const learningCurrentStreak = learningAlive ? (progress.learning_current_streak ?? 0) : 0

  return {
    xp,
    stars,
    level: levelFromXp(xp),
    levelXp: xp % LEVEL_XP,
    levelXpTarget: LEVEL_XP,
    currentStreak: liveStreak,
    longestStreak,
    lastCheckinDate: progress.last_checkin_date ?? null,
    checkedInToday,
    checkin: {
      cycleDay,
      todayStars: todayReward?.stars ?? 0,
      todayXp: todayReward?.xp ?? 0,
      nextCycleDay: todayMissed ? cycleDay : checkinCycleDay(liveStreak + 1),
      days: checkinDays,
    },
    learning: {
      currentStreak: learningCurrentStreak,
      longestStreak: Math.max(progress.learning_longest_streak ?? 0, learningCurrentStreak),
      studiedToday: learningLast === today,
      lastStudyDate: learningLast ?? null,
      rewardStars: STUDY_DAY_REWARD.stars,
      rewardXp: STUDY_DAY_REWARD.xp,
    },
    equipped: { frame: progress.equipped_frame, banner: progress.equipped_banner, theme: progress.equipped_theme },
    owned: [...owned],
    badges: badgeList,
    catalog,
    nextUnlock: nextUnlock ? { ...nextUnlock, starsNeeded: Math.max(0, nextUnlock.cost - stars) } : null,
  }
}

export type RewardsProfile = Awaited<ReturnType<typeof getRewardsProfile>>
export type CheckinResult = Awaited<ReturnType<typeof dailyCheckIn>>

async function notifyLevelUp(admin: Admin, input: { studentId: string; ownerId: string; level: number }) {
  await createStudentNotification(admin, {
    studentId: input.studentId,
    ownerId: input.ownerId,
    kind: 'level_up',
    title: `Level ${input.level} unlocked!`,
    body: `You reached Level ${input.level}. Keep studying to unlock the next reward tier.`,
    linkHref: '/student/profile',
    metadata: { level: input.level },
    dedupeKey: `level:${input.level}`,
  }).catch(() => false)
}

async function notifyEarnedBadges(admin: Admin, studentId: string, ownerId: string, newBadges: { id: string; name: string; description: string; stars: number; tier: string }[], linkHref: string) {
  if (!newBadges.length) return
  await Promise.all(newBadges.map(badge => createStudentNotification(admin, {
    studentId,
    ownerId,
    kind: 'achievement_unlocked',
    title: `Achievement unlocked: ${badge.name}`,
    body: `${badge.description} +${badge.stars} stars added to your reward bank.`,
    linkHref,
    metadata: { badge_id: badge.id, tier: badge.tier },
    dedupeKey: `badge:${badge.id}`,
  }).catch(() => false)))
}

async function awardBadges(admin: Admin, studentId: string, ownerId: string, ids: BadgeId[]) {
  if (!ids.length) return []
  const { data: inserted, error } = await admin.from('student_badges')
    .upsert(ids.map(badgeId => ({ student_id: studentId, badge_id: badgeId })), { onConflict: 'student_id,badge_id', ignoreDuplicates: true })
    .select('badge_id')
  if (error) throw new Error('Study badge could not be saved.')
  const insertedIds = new Set((inserted ?? []).map(row => row.badge_id as string))
  const newlyEarned = BADGES.filter(badge => insertedIds.has(badge.id))
  const bonusStars = newlyEarned.reduce((total, badge) => total + badge.stars, 0)
  if (bonusStars > 0) {
    const progress = await ensureProgress(admin, studentId, ownerId)
    const { error: rewardError } = await admin.from('student_progress').update({ stars: (progress.stars ?? 0) + bonusStars, updated_at: new Date().toISOString() }).eq('student_id', studentId)
    if (rewardError) throw new Error('Badge star reward could not be saved.')
  }
  return newlyEarned.map(badge => ({ ...badge, earnedAt: new Date().toISOString() }))
}

export async function dailyCheckIn(admin: Admin, input: { studentId: string; ownerId: string }) {
  const date = indiaDate()
  const progress = await ensureProgress(admin, input.studentId, input.ownerId)
  const previousLevel = levelFromXp(progress.xp ?? 0)
  const already = async () => {
    const profile = await getRewardsProfile(admin, input.studentId, input.ownerId)
    return { alreadyCheckedIn: true, awarded: { xp: 0, stars: 0 }, newBadges: [], levelUp: false, level: profile.level, streak: profile.currentStreak, checkinDay: profile.checkin.cycleDay, profile }
  }
  if (progress.last_checkin_date === date) return already()

  const streak = progress.last_checkin_date === shiftDate(date, -1) ? (progress.current_streak ?? 0) + 1 : 1
  const cycleDay = checkinCycleDay(streak)
  const reward = CHECKIN_REWARDS[cycleDay - 1]

  const { error } = await admin.from('student_checkins').insert({ student_id: input.studentId, checkin_date: date, xp_awarded: reward.xp })
  if (error?.code === '23505') return already()
  if (error) throw new Error('Check-in could not be saved.')

  const { error: updateError } = await admin.from('student_progress').update({
    xp: (progress.xp ?? 0) + reward.xp,
    stars: (progress.stars ?? 0) + reward.stars,
    current_streak: streak,
    longest_streak: Math.max(progress.longest_streak ?? 0, streak),
    last_checkin_date: date,
    updated_at: new Date().toISOString(),
  }).eq('student_id', input.studentId)
  if (updateError) throw new Error('Check-in reward could not be saved.')

  const milestone: BadgeId[] = ['first-spark']
  if (streak >= 7) milestone.push('streak-keeper')
  if (streak >= 14) milestone.push('streak-keeper-silver')
  if (streak >= 30) milestone.push('streak-keeper-gold')
  const newBadges = await awardBadges(admin, input.studentId, input.ownerId, milestone)
  const badgeStars = newBadges.reduce((total, badge) => total + badge.stars, 0)
  const nextProfile = await getRewardsProfile(admin, input.studentId, input.ownerId)
  const levelUp = nextProfile.level > previousLevel

  await Promise.all([
    levelUp ? notifyLevelUp(admin, { studentId: input.studentId, ownerId: input.ownerId, level: nextProfile.level }) : Promise.resolve(),
    notifyEarnedBadges(admin, input.studentId, input.ownerId, newBadges, '/student/profile#badges'),
  ])

  return {
    alreadyCheckedIn: false,
    awarded: { xp: reward.xp, stars: reward.stars + badgeStars },
    newBadges,
    levelUp,
    level: nextProfile.level,
    streak,
    checkinDay: cycleDay,
    profile: nextProfile,
  }
}

export async function recordSprintRewards(admin: Admin, input: { studentId: string; ownerId: string; correctCount: number; total: number; subject: string }) {
  const progress = await ensureProgress(admin, input.studentId, input.ownerId)
  const previousXp = progress.xp ?? 0
  const previousLevel = levelFromXp(previousXp)
  const perfect = input.correctCount === input.total && input.total === 10
  const xpAwarded = 10 + input.correctCount * 2 + (perfect ? 10 : 0)
  const baseStars = 2 + (input.correctCount >= 8 ? 3 : 0) + (perfect ? 3 : 0)
  const { error } = await admin.from('student_progress').update({
    xp: previousXp + xpAwarded,
    stars: (progress.stars ?? 0) + baseStars,
    updated_at: new Date().toISOString(),
  }).eq('student_id', input.studentId)
  if (error) throw new Error('Sprint reward could not be saved.')

  const counts = await getSprintCounts(admin, input.studentId)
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
  const level = levelFromXp(previousXp + xpAwarded)
  const levelUp = level > previousLevel

  await Promise.all([
    levelUp ? notifyLevelUp(admin, { studentId: input.studentId, ownerId: input.ownerId, level }) : Promise.resolve(),
    notifyEarnedBadges(admin, input.studentId, input.ownerId, newBadges, '/student/profile#badges'),
  ])

  return { xpAwarded, starsAwarded: baseStars + badgeStars, newBadges, levelUp, level }
}

export async function redeemReward(admin: Admin, input: { studentId: string; ownerId: string; itemId: string; action?: 'equip' | 'unequip' | 'redeem' }) {
  const profile = await getRewardsProfile(admin, input.studentId, input.ownerId)
  const item = profile.catalog.find(entry => entry.id === input.itemId)
  if (!item) throw new RewardError('That reward is not available.', 404)
  const owned = new Set<string>(profile.owned)
  const isNew = !owned.has(item.id)
  const action = input.action ?? (isNew ? 'redeem' : 'equip')

  if (action === 'unequip') {
    if (!owned.has(item.id)) throw new RewardError('You do not own that reward yet.', 409)
    if (DEFAULT_OWNED.includes(item.id as (typeof DEFAULT_OWNED)[number])) throw new RewardError('The default style is always active.', 409)
    const fallback = DEFAULT_EQUIPPED[item.category]
    const { error } = await admin.from('student_progress').update({ [EQUIPPED_COLUMN[item.category]]: fallback, updated_at: new Date().toISOString() }).eq('student_id', input.studentId)
    if (error) throw new Error('Reward could not be unequipped.')
    return { redeemed: false, equipped: false, unequipped: true, profile: await getRewardsProfile(admin, input.studentId, input.ownerId) }
  }

  if (action === 'redeem' && !isNew) throw new RewardError('You already own this reward.', 409)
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
  update[EQUIPPED_COLUMN[item.category]] = item.id
  const { error } = await admin.from('student_progress').update(update).eq('student_id', input.studentId)
  if (error) throw new Error('Reward could not be saved.')

  if (isNew) {
    await createStudentNotification(admin, {
      studentId: input.studentId,
      ownerId: input.ownerId,
      kind: 'reward_earned',
      title: `Reward unlocked: ${item.name}`,
      body: `You redeemed ${item.name} for ${item.cost} stars. It is now equipped on your profile.`,
      linkHref: '/student/profile#rewards',
      metadata: { item_id: item.id, category: item.category, cost: item.cost },
      dedupeKey: `reward:${item.id}`,
    }).catch(() => false)
  }

  return { redeemed: isNew, equipped: true, unequipped: false, itemId: item.id, profile: await getRewardsProfile(admin, input.studentId, input.ownerId) }
}

export type StudyDaySource = 'daily_fact' | 'chapter' | 'sprint' | 'exam'

export async function recordStudentStudyDay(admin: Admin, input: { studentId: string; ownerId: string; source: StudyDaySource }) {
  const before = await ensureProgress(admin, input.studentId, input.ownerId)
  const previousLevel = levelFromXp(before.xp ?? 0)
  const { data, error } = await admin.rpc('record_student_study_day', {
    p_student_id: input.studentId,
    p_owner_id: input.ownerId,
    p_source: input.source,
  })
  if (error || !data || typeof data !== 'object') throw new Error('Study reward could not be saved.')
  const result = data as { recorded: boolean; streak: number; xp_awarded: number; stars_awarded: number }
  const profile = await getRewardsProfile(admin, input.studentId, input.ownerId)
  const levelUp = profile.level > previousLevel
  if (result.recorded) {
    await Promise.all([
      levelUp ? notifyLevelUp(admin, { studentId: input.studentId, ownerId: input.ownerId, level: profile.level }) : Promise.resolve(),
      result.streak > 0 && result.streak % 7 === 0 ? createStudentNotification(admin, {
        studentId: input.studentId,
        ownerId: input.ownerId,
        kind: 'reward_earned',
        title: `${result.streak}-day learning streak!`,
        body: `You studied today and kept your streak alive. +${STUDY_DAY_REWARD.stars} stars and +${STUDY_DAY_REWARD.xp} XP added to your progress.`,
        linkHref: '/student/profile#study-hub',
        metadata: { learning_streak: result.streak },
        dedupeKey: `learning-streak:${result.streak}`,
      }).catch(() => false) : Promise.resolve(),
    ])
  }
  return { ...result, levelUp, level: profile.level, profile }
}

export async function completeStudentChapter(admin: Admin, input: { studentId: string; ownerId: string; chapterId: string }) {
  const before = await ensureProgress(admin, input.studentId, input.ownerId)
  const previousLevel = levelFromXp(before.xp ?? 0)
  const { data, error } = await admin.rpc('complete_student_chapter', {
    p_student_id: input.studentId,
    p_owner_id: input.ownerId,
    p_chapter_id: input.chapterId,
  })
  if (error || !data || typeof data !== 'object') throw new RewardError('That chapter could not be marked complete.', 400)
  const result = data as { recorded: boolean; chapter_title: string; subject: string; xp_awarded: number; stars_awarded: number; learning_recorded: boolean; learning_streak: number }
  const profile = await getRewardsProfile(admin, input.studentId, input.ownerId)
  const levelUp = profile.level > previousLevel

  if (result.recorded) {
    await Promise.all([
      createStudentNotification(admin, {
        studentId: input.studentId,
        ownerId: input.ownerId,
        kind: 'reward_earned',
        title: `Chapter complete: ${result.chapter_title}`,
        body: `${result.subject} chapter finished. +${result.stars_awarded} stars and +${result.xp_awarded} XP added to your progress.`,
        linkHref: '/student/profile#study-hub',
        metadata: { chapter_id: input.chapterId, subject: result.subject },
        dedupeKey: `chapter:${input.chapterId}`,
      }).catch(() => false),
      levelUp ? notifyLevelUp(admin, { studentId: input.studentId, ownerId: input.ownerId, level: profile.level }) : Promise.resolve(),
      result.learning_streak > 0 && result.learning_streak % 7 === 0 ? createStudentNotification(admin, {
        studentId: input.studentId,
        ownerId: input.ownerId,
        kind: 'reward_earned',
        title: `${result.learning_streak}-day learning streak!`,
        body: 'You kept your learning streak alive. Open your profile to see your rewards.',
        linkHref: '/student/profile#study-hub',
        metadata: { learning_streak: result.learning_streak },
        dedupeKey: `learning-streak:${result.learning_streak}`,
      }).catch(() => false) : Promise.resolve(),
    ])
  }
  return { ...result, levelUp, level: profile.level, profile }
}

export async function getStudentChapterTasks(admin: Admin, input: { studentId: string; ownerId: string; classLevel: number }) {
  const [{ data: syllabi, error: syllabusError }, { data: completionRows, error: completionError }] = await Promise.all([
    admin.from('syllabi').select('id,subject,syllabus_chapters(id,title,topics,target_date,position)').eq('owner_id', input.ownerId).eq('class_level', input.classLevel).eq('status', 'active').order('position'),
    admin.from('student_chapter_completions').select('chapter_id,completed_at').eq('student_id', input.studentId),
  ])
  if (syllabusError || completionError) throw new Error('Chapter tasks could not be loaded.')
  const completedAt = new Map((completionRows ?? []).map(row => [row.chapter_id as string, row.completed_at as string]))
  const tasks: ChapterTask[] = []
  for (const syllabus of syllabi ?? []) {
    const chapters = Array.isArray(syllabus.syllabus_chapters) ? syllabus.syllabus_chapters as { id: string; title: string; topics: string[] | null; target_date: string | null; position: number }[] : []
    for (const chapter of [...chapters].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))) {
      tasks.push({
        id: chapter.id,
        title: chapter.title,
        subject: syllabus.subject as string,
        topics: Array.isArray(chapter.topics) ? chapter.topics : [],
        targetDate: chapter.target_date ?? null,
        completed: completedAt.has(chapter.id),
        completedAt: completedAt.get(chapter.id) ?? null,
      })
    }
  }
  const total = tasks.length
  const completed = tasks.filter(task => task.completed).length
  const ordered = [...tasks].sort((first, second) => {
    if (first.completed !== second.completed) return first.completed ? 1 : -1
    if (first.targetDate && second.targetDate && first.targetDate !== second.targetDate) return first.targetDate < second.targetDate ? -1 : 1
    if (Boolean(first.targetDate) !== Boolean(second.targetDate)) return first.targetDate ? -1 : 1
    return 0
  })
  return { total, completed, tasks: ordered.slice(0, 6) }
}
