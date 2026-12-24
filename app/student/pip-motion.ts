import type { BuddyId } from './pip-buddies'

export type BuddyState = 'idle' | 'petted' | 'rapid_tap' | 'dragging' | 'exam_focus' | 'post_exam_rest' | 'celebrate' | 'night_sleep' | 'landing'
export const motionPreviews = [
  ['Active', 'idle'], ['Exam', 'exam_focus'], ['Post-Exam Rest', 'post_exam_rest'],
  ['Celebrate', 'celebrate'], ['Night', 'night_sleep'], ['Zoomies', 'rapid_tap'],
  ['Petted', 'petted'], ['Dragging', 'dragging'], ['Landing', 'landing'],
] as const satisfies readonly (readonly [string, BuddyState])[]

export const actionLength = { petted: 720, rapid_tap: 1150, landing: 620, celebrate: 1800 } as const
export const unit = (n: number) => Math.max(0, Math.min(1, n))
const rad = (degrees: number) => degrees * Math.PI / 180
const wave = (seconds: number, hz: number) => Math.sin(seconds * hz * Math.PI * 2)
const smooth = (n: number) => n * n * (3 - 2 * n)
const parabola = (n: number) => 4 * n * (1 - n)
const phase = (n: number) => ((n % 1) + 1) % 1

export function travelPose(id: BuddyId, t: number) {
  const step = smooth(unit(t / .83))
  const envelope = smooth(unit(t * 12)) * smooth(unit((.87 - t) * 10))
  const f = id === 'rabbit' ? 2 : id === 'owl' || id === 'puppy' ? 3 : 6
  const hop = phase(t / .87 * f)
  const height = { fox: 4, owl: 32, rabbit: 30, otter: 3, puppy: 22 }[id]
  return { distance: step, lift: parabola(hop) * height * envelope, gait: envelope }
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

export function buddyPose(id: BuddyId, state: BuddyState, seconds: number, travel: number, direction: number, calm: boolean) {
  const { gait } = travelPose(id, travel)
  const landing = travel >= .83 && travel < 1 ? (travel - .83) * 1.65 : state === 'landing' ? seconds : null
  const pose = { x: 0, y: 0, roll: 0, yaw: 0, pitch: 0, width: 1, height: 1, headX: 0, headY: 0, headPitch: 0, headRoll: 0, headYaw: 0,
    earPitch: 0, earRoll: 0, eyeX: 0, eyeY: 0, eyeOpen: 1, nose: 0, wing: 0, tail: 0, curl: 0, front: 0, hind: 0, ripple: 0 }
  const owl = id === 'owl', rabbit = id === 'rabbit', otter = id === 'otter', puppy = id === 'puppy', fox = id === 'fox'
  const moving = gait > 0
  const sleepy = state === 'post_exam_rest' || state === 'night_sleep'
  const stroke = state === 'petted' ? Math.sin(Math.PI * unit(seconds / .72)) : 0
  const breath = wave(seconds, 1 / (owl ? 2.8 : 3.5))
  pose.height += breath * (sleepy ? .035 : .014)
  pose.eyeOpen = sleepy ? .09 : 1 - .91 * unit(1 - Math.abs(phase(seconds / 4.7) - .84) * 32)
  if (sleepy) {
    pose.height *= owl ? .91 : .70
    pose.width += .13
    pose.headPitch = owl ? .64 : .38
    pose.headYaw = owl ? -.65 : 0
    pose.headY = owl ? -.22 : -.38
    pose.headX = owl ? -.25 : 0
    pose.y = -.27
    pose.earPitch = rabbit ? -1.05 : 0
    pose.earRoll = rabbit ? .42 : 0
    pose.curl = fox ? 1 : 0
    pose.wing = owl ? -.36 : 0
    pose.roll = otter ? rad(61 + 7 * breath) : fox ? -.19 : 0
    pose.ripple = otter && state === 'post_exam_rest' ? phase(seconds / 2) : 0
    pose.hind = puppy ? .25 * wave(seconds, 7) * unit(1 - Math.abs(phase(seconds / 4) - .7) * 11) : 0
  } else if (state === 'exam_focus') {
    pose.x = fox ? .15 * wave(seconds, .44) : 0
    pose.y = fox ? .033 * wave(seconds, .88) : otter ? -.14 : 0
    pose.headPitch = otter ? .24 + breath * .09 : owl ? -.07 : -.1
    pose.headRoll = owl ? rad(12) * wave(seconds, .37) : 0
    pose.earPitch = rabbit ? .26 + .13 * wave(seconds, .83) : puppy ? -.27 : 0
    pose.headY = otter ? -.19 : puppy ? .08 : 0
    pose.hind = fox ? .35 * wave(seconds, 1.8) : 0
    pose.front = -pose.hind
  } else if (state === 'dragging') {
    pose.y = owl ? .10 + .10 * wave(seconds, 2) : .04
    pose.roll = otter ? rad(78 + 9 * wave(seconds, 2)) : rad(owl ? 9 : 6) * wave(seconds, 1.45)
    pose.tail = -pose.roll * 1.4
    pose.earPitch = rabbit ? -.48 : puppy ? .24 : 0
    pose.earRoll = rabbit ? .27 * wave(seconds, 3) : .14 * wave(seconds, 3)
    pose.front = (puppy ? 1.1 : .37) * wave(seconds, 4.2)
    pose.hind = rabbit ? .8 * wave(seconds, 3.7) : .3 * wave(seconds, 3)
    pose.headRoll = puppy ? -.24 : 0
  } else if (state === 'rapid_tap' || state === 'celebrate') {
    const progress = unit(seconds / (state === 'celebrate' ? 1.8 : 1.15))
    const burst = Math.sin(progress * Math.PI)
    const loop = progress * Math.PI * 2
    if (state === 'celebrate') {
      pose.y = .30 * burst * Math.abs(wave(seconds, 2.3))
      pose.roll = .14 * burst * wave(seconds, 2.3)
      pose.front = -.9 * burst
      pose.wing = .45 * burst
    } else if (fox) {
      pose.y = .36 * parabola(progress)
      pose.yaw = direction * Math.PI * smooth(progress < .66 ? progress / .66 : (1 - progress) / .34)
    } else if (owl) {
      pose.eyeX = .09 * burst * Math.sin(loop * 2)
      pose.eyeY = .07 * burst * Math.sin(loop * 4)
      pose.headRoll = .15 * burst * Math.sin(loop * 3)
    } else if (rabbit) {
      const jump = unit(progress / .43), side = unit((progress - .56) / .44)
      pose.y = .42 * (jump < .75 ? parabola(jump / .75) : 0) + .23 * parabola(side)
      pose.x = direction * .30 * parabola(side)
      pose.earPitch = -.46 * parabola(jump) + .29 * parabola(side)
    } else if (otter) {
      pose.x = .23 * burst * Math.sin(loop * 4)
      pose.roll = .23 * burst * Math.sin(loop * 4)
      pose.ripple = progress
    } else {
      pose.x = .42 * Math.sin(loop)
      pose.y = .19 * burst + .19 * Math.sin(loop * 2)
      pose.yaw = Math.PI * 2 * smooth(unit((progress - .46) / .54))
      pose.front = .9 * burst * wave(seconds, 6)
    }
  }
  if (moving) {
    pose.pitch = fox ? .12 * gait : 0
    pose.yaw += direction * gait * (owl ? .25 : .56)
    pose.roll += direction * gait * (fox ? rad(7) : otter ? rad(7) * wave(seconds, 3.4) : .05 * wave(seconds, 3))
    pose.hind = gait * wave(seconds, rabbit ? 2.6 : puppy ? 4 : 5.2) * .92
    pose.front = gait * (rabbit ? wave(seconds - .06, 2.6) * .90 : puppy ? wave(seconds - .08, 4) * 1.22 : -pose.hind)
    pose.earPitch = rabbit ? -.56 * gait * wave(seconds, 2.6) : 0
    pose.tail += (fox ? .42 * wave(seconds - .09, 5.2) : .29 * wave(seconds, 3.4)) * gait
  }
  if (owl && (moving || state === 'dragging')) {
    pose.wing += rad([-28, 22, -3][Math.floor(phase(seconds * 4.5) * 3)])
  }
  if (landing !== null && !sleepy) {
    pose.height *= landingScale(id, landing)
    pose.width += (1 - pose.height) * .55
    pose.y -= (1 - pose.height) * .76
    pose.tail += fox ? .38 * Math.sin(landing * 24) * Math.exp(-7 * landing) : 0
    if (rabbit && landing < .4) pose.nose = .031 * wave(landing, 9)
    if (puppy && landing > .12) pose.earRoll += .42 * Math.sin((landing - .12) * 26) * Math.exp(-8 * (landing - .12))
    if (otter) { pose.x -= direction * .16 * (1 - unit(landing / .30)) ** 2; pose.ripple = unit(landing / .52) }
  }
  if (owl && !moving && !sleepy && state === 'idle') pose.headYaw = rad(14) * wave(seconds, .30)
  if (puppy && !sleepy) pose.tail += (moving || state === 'rapid_tap' || state === 'celebrate' ? .52 * wave(seconds, 10) : .24 * wave(seconds, 2))
  pose.headRoll += stroke * .17
  pose.eyeOpen *= 1 - .78 * stroke
  if (calm) {
    pose.x = 0; pose.y *= .45; pose.yaw = 0; pose.roll *= sleepy ? .75 : .10; pose.pitch = 0
    pose.height = sleepy ? .78 : 1 - stroke * .012; pose.width = sleepy ? 1.09 : 1
    pose.front = 0; pose.hind = 0; pose.tail = 0; pose.wing = sleepy ? pose.wing : 0; pose.ripple = 0
    pose.headRoll *= .28; pose.headYaw *= sleepy ? 1 : .24; pose.earRoll *= sleepy ? 1 : .12; pose.earPitch *= sleepy ? 1 : .15
    pose.eyeX = 0; pose.eyeY = 0; pose.nose = 0; pose.eyeOpen = sleepy ? .09 : 1 - stroke * .55
  }
  return pose
}

const schoolHour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: 'numeric', hourCycle: 'h23' })
export function deskBuddyState(now: number, examInProgress: boolean, submittedAt: number | null): BuddyState {
  if (examInProgress) return 'exam_focus'
  const elapsed = submittedAt === null ? Infinity : now - submittedAt
  if (elapsed >= 0 && elapsed < 8_000) return 'celebrate'
  if (elapsed >= 0 && elapsed < 12 * 60_000) return 'post_exam_rest'
  const hour = Number(schoolHour.format(now))
  return hour >= 21 || hour < 6 ? 'night_sleep' : 'idle'
}
