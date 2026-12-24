import type { BuddyId } from './pip-buddies'

export type BuddyState = 'idle' | 'petted' | 'rapid_tap' | 'dragging' | 'exam_focus' | 'post_exam_rest' | 'celebrate' | 'night_sleep' | 'landing'
export const motionPreviews = [
  ['Active', 'idle'], ['Exam', 'exam_focus'], ['Post-Exam Rest', 'post_exam_rest'],
  ['Celebrate', 'celebrate'], ['Night Sleep', 'night_sleep'], ['Zoomies', 'rapid_tap'],
  ['Petted', 'petted'], ['Dragging', 'dragging'], ['Landing', 'landing'],
] as const satisfies readonly (readonly [string, BuddyState])[]

export const actionLength = { petted: 720, rapid_tap: 1150, landing: 620, celebrate: 1800 } as const
export const unit = (n: number) => Math.max(0, Math.min(1, n))
const rad = (degrees: number) => degrees * Math.PI / 180
const wave = (seconds: number, hz: number) => Math.sin(seconds * hz * Math.PI * 2)
const smooth = (n: number) => n * n * (3 - 2 * n)
const parabola = (n: number) => 4 * n * (1 - n)
const phase = (n: number) => ((n % 1) + 1) % 1
const arc = (n: number) => Math.sin(Math.PI * unit(n)) ** 2
const touchdown = .80
const strides = { fox: 4, owl: 1, rabbit: 2, otter: 3, puppy: 3 } as const
const strideHeight = { fox: 4, owl: 34, rabbit: 28, otter: 2, puppy: 18 } as const
const breathPeriod = { fox: 3.7, owl: 2.8, rabbit: 3.1, otter: 4.2, puppy: 3.5 } as const

export const isRestingBuddy = (state: BuddyState) => state === 'post_exam_rest' || state === 'night_sleep'

export function travelPose(id: BuddyId, t: number) {
  const progress = unit(t / touchdown)
  if (progress === 0 || progress === 1) return { distance: progress, lift: 0, gait: 0 }
  const gait = smooth(unit(progress / .12)) * smooth(unit((1 - progress) / .14))
  const hop = phase(progress * strides[id])
  const distance = smooth(progress)
  const lift = (id === 'owl' ? arc(progress) : parabola(hop)) * strideHeight[id] * (id === 'owl' ? 1 : .65 + gait * .35)
  return { distance, lift, gait }
}

function landingScale(id: BuddyId, seconds: number) {
  if (id === 'rabbit') {
    const damping = 22 / 2
    const frequency = Math.sqrt(380 - damping ** 2)
    return 1 - .18 * Math.exp(-damping * seconds) * (Math.cos(frequency * seconds) + damping / frequency * Math.sin(frequency * seconds))
  }
  const depth = { fox: .15, owl: .09, otter: .12, puppy: .2 }[id]
  const rebound = id === 'fox' ? .08 : id === 'owl' ? .025 : .06
  if (seconds < .1) return 1 - depth * (1 - smooth(unit(seconds / .1))) + rebound * smooth(unit(seconds / .1))
  return 1 + rebound * Math.exp(-12 * (seconds - .1)) * Math.cos(21 * (seconds - .1))
}

const restingPostures = {
  fox: { height: .79, headX: -.13, headY: -.32, headPitch: .31, headRoll: -.19, curl: .86, tuck: .85 },
  owl: { height: .92, headX: -.31, headY: -.26, headYaw: -.63, headPitch: .44, headRoll: .24, wing: .25, tuck: .44 },
  rabbit: { height: .82, headY: -.21, headPitch: .19, earPitch: -.88, earRoll: .57, tuck: 1 },
  otter: { height: .88, headY: -.22, headPitch: .17, roll: rad(51), tuck: .52, frontBoth: -.48 },
  puppy: { height: .76, headY: -.42, headPitch: .29, earPitch: .17, frontBoth: -1.05, tuck: .35 },
} as const

function blink(seconds: number, interval: number) {
  const t = phase(seconds / interval + .28)
  return arc(1 - unit((1 - t) * interval / .17))
}

export function buddyPose(id: BuddyId, state: BuddyState, seconds: number, travel: number, direction: number, calm: boolean, journeySeconds = 1.1) {
  const { gait } = travelPose(id, travel)
  const traveling = travel < 1
  const landing = traveling && travel >= touchdown ? (travel - touchdown) / (1 - touchdown) * .56 : state === 'landing' ? seconds : null
  const pose = { x: 0, y: 0, roll: 0, yaw: 0, pitch: 0, width: 1, height: 1, headX: 0, headY: 0, headPitch: 0, headRoll: 0, headYaw: 0,
    earPitch: 0, earRoll: 0, eyeX: 0, eyeY: 0, eyeOpen: 1, nose: 0, wing: 0, tail: 0, curl: 0, front: 0, hind: 0, frontBoth: 0, hindBoth: 0, tuck: 0, ripple: 0 }
  const owl = id === 'owl', rabbit = id === 'rabbit', otter = id === 'otter', puppy = id === 'puppy', fox = id === 'fox'
  const resting = isRestingBuddy(state)
  const sleeping = state === 'night_sleep'
  const breath = calm ? 0 : wave(seconds, 1 / (breathPeriod[id] * (sleeping ? 1.22 : 1)))
  const stroke = state === 'petted' ? arc(seconds * 1000 / actionLength.petted) : 0

  if (resting) {
    Object.assign(pose, restingPostures[id])
    pose.width = owl ? 1.04 : 1.09
    pose.height += breath * (sleeping ? .018 : .026) - (sleeping ? .025 : 0)
    pose.headY += breath * .016 - (sleeping ? .06 : 0)
    pose.headPitch += sleeping ? .10 : breath * .025
    pose.eyeOpen = sleeping ? .035 : .23 - .11 * breath
    pose.curl = fox && sleeping ? 1 : pose.curl
    if (owl && sleeping) pose.wing += .14
    if (rabbit && !sleeping && !calm) pose.nose = .014 * wave(seconds, 5) * arc((phase(seconds / 4.3) - .65) / .22)
    if (otter) {
      pose.roll += rad((sleeping ? 14 : 0) + breath * (sleeping ? 2 : 5))
      pose.y = sleeping ? -.35 : -.28
      pose.ripple = !calm && !sleeping ? phase(seconds / 2.5) : 0
    }
    if (puppy && !calm) {
      const twitch = arc((phase(seconds / (sleeping ? 8 : 5)) - .64) / .13)
      pose.hind = .22 * twitch * wave(seconds, 6)
    }
    return pose
  }

  const idle = state === 'idle' && !traveling
  pose.height += idle || state === 'exam_focus' ? breath * .011 : 0
  pose.eyeOpen = calm || traveling ? 1 : 1 - .96 * blink(seconds, breathPeriod[id] + 1.1)
  if (idle) {
    const glance = wave(seconds, .26)
    pose.headYaw = rad(owl ? 14 : 6) * glance
    pose.headRoll = rad(otter ? 6 : 3) * wave(seconds, .19)
    pose.earRoll = owl ? 0 : .05 * wave(seconds, .47)
    if (rabbit) pose.nose = .018 * wave(seconds, 6) * arc(phase(seconds / 3.4) / .72)
    if (puppy) pose.tail = .21 * wave(seconds, 2)
    if (fox) pose.tail = .12 * wave(seconds, .72)
  } else if (state === 'exam_focus') {
    const pace = wave(seconds, .43)
    pose.x = fox ? .16 * pace : 0
    pose.headYaw = fox ? .22 * wave(seconds + .3, .43) : 0
    pose.headPitch = otter ? .26 + breath * .05 : owl ? -.07 : -.08
    pose.headRoll = owl ? rad(11) * wave(seconds, .34) : puppy ? -.12 : 0
    pose.earPitch = rabbit ? .22 + .10 * wave(seconds, .68) : puppy ? -.21 : 0
    pose.headY = otter ? -.20 : puppy ? .06 : 0
    pose.tuck = otter ? .30 : 0
    pose.frontBoth = otter ? -.42 : 0
    pose.hind = fox ? .22 * wave(seconds, 1.72) * Math.abs(pace) : 0
    pose.front = -pose.hind
  } else if (state === 'dragging') {
    pose.y = owl ? .09 + .05 * wave(seconds, 1.9) : .025
    pose.roll = otter ? rad(62 + 7 * wave(seconds, 1.8)) : rad(owl ? 8 : 6) * wave(seconds, 1.4)
    pose.tail = fox ? -1.35 * pose.roll : .20 * wave(seconds, puppy ? 5 : 2.5)
    pose.earPitch = rabbit ? -.44 : puppy ? .20 : 0
    pose.earRoll = (rabbit ? .23 : .11) * wave(seconds - .08, 2.6)
    pose.front = (puppy ? .94 : .32) * wave(seconds, 3.8)
    pose.hind = rabbit ? .68 * wave(seconds, 3.4) : .25 * wave(seconds, 2.7)
    pose.headRoll = puppy ? -.21 : -pose.roll * .24
    if (owl) pose.wing = rad(-3 + 25 * wave(seconds, 3.5))
  } else if (state === 'rapid_tap' || state === 'celebrate') {
    const progress = unit(seconds * 1000 / actionLength[state])
    const burst = arc(progress)
    const loop = progress * 2 * Math.PI
    if (state === 'celebrate') {
      const jump = arc(progress / .53), settle = arc((progress - .56) / .44)
      pose.y = (owl ? .38 : rabbit ? .40 : puppy ? .32 : .22) * jump + .10 * settle
      pose.roll = (otter ? .22 : .10) * burst * Math.sin(loop)
      pose.frontBoth = -(otter ? .55 : .72) * jump
      pose.wing = owl ? rad(24) * jump : 0
      pose.tail = puppy ? .55 * burst * wave(seconds, 10) : fox ? .31 * settle : 0
      pose.earRoll = (rabbit || puppy ? .25 : .09) * settle * Math.sin(loop * 2)
    } else if (fox) {
      pose.height -= .10 * arc(progress / .23)
      pose.y = .37 * arc((progress - .13) / .70)
      pose.yaw = direction * Math.PI * arc((progress - .10) / .86)
      pose.tail = -.47 * burst * Math.sin(loop + .4)
    } else if (owl) {
      pose.eyeX = .09 * burst * Math.sin(loop * 2)
      pose.eyeY = .07 * burst * Math.sin(loop * 4)
      pose.headRoll = .19 * burst * Math.sin(loop * 2)
    } else if (rabbit) {
      const jump = arc((progress - .08) / .32), sideHop = arc((progress - .55) / .39)
      pose.y = .43 * jump + .25 * sideHop
      pose.x = direction * .29 * sideHop
      pose.hindBoth = -.71 * jump
      pose.earPitch = -.42 * jump + .29 * sideHop
    } else if (otter) {
      pose.x = .23 * burst * Math.sin(loop * 3)
      pose.roll = .31 * burst * Math.sin(loop * 3 - .42)
      pose.front = .67 * burst * Math.sin(loop * 3)
      pose.ripple = progress
    } else {
      pose.x = .58 * burst * Math.sin(loop * 1.5)
      pose.y = .28 * arc(progress / .53) + .28 * arc((progress - .52) / .45)
      pose.yaw = .72 * burst * Math.sin(loop * 2) + 2 * Math.PI * smooth(unit((progress - .49) / .48))
      pose.roll = -.20 * burst * Math.sin(loop * 1.5)
      pose.front = .91 * burst * wave(seconds, 5)
      pose.tail = .58 * burst * wave(seconds, 10)
    }
  }
  if (gait > 0) {
    const step = unit(travel / touchdown) * strides[id]
    const hind = wave(step, 1), front = wave(step - .06 * strides[id] / (journeySeconds * touchdown), 1)
    pose.pitch = fox ? rad(7) * gait : owl ? rad(9) * gait : .045 * gait * hind
    pose.yaw += direction * gait * (owl ? .28 : .74)
    pose.roll += gait * (otter ? rad(7) * hind : direction * (fox ? -.09 : -.04))
    pose.hind = gait * (rabbit ? 0 : hind * (puppy ? .73 : .53))
    pose.front = gait * (rabbit ? 0 : (puppy ? front * .88 : -hind * .46))
    pose.hindBoth = gait * (rabbit ? -.86 * hind : puppy ? -.39 * hind : 0)
    pose.frontBoth = gait * (rabbit ? -.63 * front : puppy ? -.56 * front : 0)
    pose.earPitch = rabbit ? -.51 * gait * Math.cos(step * 2 * Math.PI) : puppy ? .19 * gait * front : 0
    pose.earRoll = puppy ? .17 * gait * front : 0
    pose.tail = gait * (fox ? .42 * wave(step - .23, 1) : puppy ? .52 * wave(travel * journeySeconds, 10) : .29 * wave(step - .15, 1))
    if (owl) pose.wing = gait * rad(-3 + 25 * wave(travel * journeySeconds, 3.5))
  }
  if (traveling && landing === null) {
    const compression = (1 - landingScale(id, 0)) * smooth(unit((travel - (touchdown - .035)) / .035))
    pose.height *= 1 - compression
    pose.width += compression * .48
  }
  if (landing !== null) {
    const settle = 1 - smooth(unit((landing - .42) / .14))
    const scale = 1 + (landingScale(id, landing) - 1) * settle
    pose.height *= scale
    pose.width += (1 - scale) * .48
    if (fox) pose.tail += .37 * Math.sin(landing * 23) * Math.exp(-7 * landing) * settle
    if (owl) pose.hindBoth = -.22 * arc(landing / .27)
    if (rabbit) pose.nose += .032 * wave(landing, 9) * (1 - smooth(unit(landing / .44)))
    if (puppy && landing > .12) pose.earRoll += .40 * wave(landing - .12, 4.25) * Math.exp(-8 * (landing - .12)) * settle
    if (otter) {
      pose.x -= direction * .15 * arc(landing / .34)
      pose.ripple = unit(landing / .53)
    }
  }
  pose.headRoll += stroke * .17
  pose.headY -= stroke * .13
  pose.eyeOpen *= 1 - .92 * stroke
  if (calm) {
    pose.x = 0; pose.y = 0; pose.yaw = 0; pose.roll = 0; pose.pitch = 0; pose.height = 1; pose.width = 1
    pose.front = 0; pose.hind = 0; pose.frontBoth = 0; pose.hindBoth = 0; pose.tail = 0; pose.wing = 0; pose.ripple = 0
    pose.headRoll *= .30; pose.headYaw *= .24; pose.earRoll *= .12; pose.earPitch *= .15
    pose.eyeX = 0; pose.eyeY = 0; pose.nose = 0
  }
  return pose
}

export type AnimalPose = ReturnType<typeof buddyPose>
export function blendBuddyPose(from: AnimalPose, to: AnimalPose, progress: number): AnimalPose {
  if (progress <= 0) return from
  if (progress >= 1) return to
  const amount = smooth(progress)
  const pose = { ...to }
  for (const key of Object.keys(pose) as (keyof AnimalPose)[]) {
    if (key === 'ripple') continue
    const delta = to[key] - from[key]
    pose[key] = from[key] + (key === 'yaw' ? Math.atan2(Math.sin(delta), Math.cos(delta)) : delta) * amount
  }
  return pose
}

export const postExamRestMs = 12 * 60_000
export const buddySleepSchedule = { start: 22, end: 6, label: '10 PM–6 AM', timeZone: 'Asia/Kolkata' } as const
const schoolHour = new Intl.DateTimeFormat('en-GB', { timeZone: buddySleepSchedule.timeZone, hour: 'numeric', hourCycle: 'h23' })
export function deskBuddyState(now: number, examInProgress: boolean, submittedAt: number | null): BuddyState {
  if (examInProgress) return 'exam_focus'
  const elapsed = submittedAt === null ? Infinity : now - submittedAt
  if (elapsed >= 0 && elapsed < actionLength.celebrate) return 'celebrate'
  const hour = Number(schoolHour.format(now))
  if (hour >= buddySleepSchedule.start || hour < buddySleepSchedule.end) return 'night_sleep'
  return elapsed >= 0 && elapsed < postExamRestMs ? 'post_exam_rest' : 'idle'
}
