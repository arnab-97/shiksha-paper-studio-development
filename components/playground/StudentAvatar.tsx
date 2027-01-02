'use client'

import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Player, Point, Profile } from '@/lib/playground/types'
import { accents, bags, hairColors, styleFor, type StylePrefs } from '@/lib/playground/style'
import { surfaceHeight } from '@/lib/playground/collision'
import { usePlaygroundStore, worldFrame } from '@/lib/playground/store'
import { finish, radial } from './campusMaterials'
import { PetCompanion } from './PetCompanion'
import { SceneLabel } from './SceneLabel'

const parts = {
  oval: new T.SphereGeometry(0.5, 12, 9),
  soft: new RoundedBoxGeometry(1, 1, 1, 2, 0.28),
  lens: new T.TorusGeometry(0.081, 0.008, 5, 22),
  skirt: new T.CylinderGeometry(0.29, 0.385, 0.31, 16),
  leg: new T.CylinderGeometry(0.51, 0.4, 1, 10),
}
const palette = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 })
const cloth = finish('cloth')
cloth.vertexColors = true
const contact = new T.MeshBasicMaterial({ map: radial(false), transparent: true, opacity: 0.85, depthWrite: false })
type Piece = [keyof typeof parts, string, Point, Point, Point?]
const cache = new Map<string, T.BufferGeometry>()
// Combine rigid details once per joint. All students with this outfit share GPU buffers.
function joint(name: string, pieces: Piece[]) {
  const geometry = mergeGeometries(
    pieces.map(([kind, color, p, s, r]) => {
      const base = parts[kind],
        g = base.index ? base.toNonIndexed() : base.clone()
      g.scale(...s)
      if (r) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...r)))
      g.translate(...p)
      const rgb = new T.Color(color),
        attr = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
      for (let i = 0; i < attr.count; i++) attr.setXYZ(i, rgb.r, rgb.g, rgb.b)
      g.setAttribute('color', attr)
      return g
    })
  )
  cache.set(name, geometry)
}
const sides = [-1, 1]
const upAxis = new T.Vector3(0, 1, 0)
const users = new Map<string, number>()
function buildRig(key: string, gender: Profile['gender'], style: StylePrefs) {
  if (cache.has(key + 'face')) return
  const female = gender === 'female',
    male = gender === 'male'
  const skin = female ? '#de9f74' : male ? '#ca885d' : '#af704b'
  const hair = hairColors[style.hair],
    ink = '#251d29'
  const coat = accents[style.accent],
    trim = new T.Color(coat).multiplyScalar(0.43).getStyle()
  const bag = bags[style.backpack],
    jean = female ? '#282737' : male ? '#354765' : '#495565',
    white = '#fff6dc'
  const locks: Piece[] = []
  const face: Piece[] = [
    [
      female ? 'oval' : 'soft',
      skin,
      [0, 0, 0],
      female ? [0.51, 0.484, 0.455] : male ? [0.48, 0.446, 0.424] : [0.468, 0.443, 0.424],
    ],
    ['oval', skin, [0, -0.032, 0.211], [0.059, 0.058, 0.052]],
    ['oval', hair, [0, 0.16, -0.032], [0.54, 0.246, 0.49]],
    ['soft', hair, [0, 0.05, -0.144], [0.495, 0.388, 0.207]],
  ]
  const eyes: Piece[] = [],
    torso: Piece[] = [
      ['soft', coat, [0, 0.265, 0], [female ? 0.466 : male ? 0.578 : 0.534, female ? 0.52 : 0.599, 0.366]],
      ['oval', coat, [0, 0.495, -0.108], [0.618, 0.264, 0.415]],
      ['oval', trim, [0, 0.537, -0.107], [0.49, 0.18, 0.362]],
      ['leg', skin, [0, 0.585, 0], [0.202, 0.19, 0.205]],
      ['soft', bag, [0, 0.276, -0.236], female ? [0.37, 0.39, 0.213] : [0.46, 0.51, 0.219]],
      ['soft', bag, [0, 0.19, -0.351], [female ? 0.29 : 0.37, 0.19, 0.103]],
      ['soft', gold, [0, 0.257, -0.407], [0.274, 0.019, 0.012]],
      ['soft', trim, [0, 0.143, 0.187], [0.355, 0.022, 0.012]],
      ['soft', trim, [0, 0.004, 0], [0.525, 0.083, 0.36]],
    ]
  if (female) {
    torso.push(['skirt', trim, [0, -0.062, 0], [1, 1, 0.84]], ['oval', gold, [0.14, 0.134, -0.41], [0.065, 0.087, 0.042]])
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8
      torso.push([
        'leg',
        i % 2 ? coat : trim,
        [0.325 * Math.sin(a), -0.062, 0.274 * Math.cos(a)],
        [0.091, 0.302, 0.075],
        [-0.24, a, 0],
      ])
    }
    for (const s of sides) torso.push(['oval', white, [s * 0.08, 0.462, 0.194], [0.188, 0.094, 0.078], [0, 0, s * 0.38]])
    torso.push(['oval', gold, [0, 0.452, 0.232], [0.066, 0.066, 0.038]])
  } else if (male) {
    torso.push(['soft', white, [0, 0.247, 0.19], [0.018, 0.454, 0.025]])
    for (const s of sides) torso.push(['soft', white, [s * 0.203, 0.342, 0.192], [0.059, 0.104, 0.02], [0, 0, s * 0.16]])
  } else {
    torso.push(['soft', trim, [0, 0.29, 0], [0.545, 0.157, 0.375]], ['soft', white, [0, 0.32, 0.188], [0.49, 0.033, 0.012]])
  }
  if (male) {
    torso.push(['oval', trim, [0, 0.487, -0.16], [0.56, 0.21, 0.32]])
    for (const s of sides)
      torso.push(
        ['soft', white, [s * 0.081, 0.408, 0.2], [0.018, 0.19, 0.025]],
        ['oval', gold, [s * 0.081, 0.304, 0.2], [0.035, 0.052, 0.032]]
      )
  } else if (!female) torso.push(['soft', trim, [0, 0.195, -0.403], [0.32, 0.052, 0.028]])
  else torso.push(['oval', gold, [0.148, 0.217, -0.41], [0.022, 0.1, 0.022]])
  if (style.scarf) {
    torso.push(
      ['oval', '#c94751', [0, 0.54, 0], [0.615, 0.16, 0.48]],
      ['soft', '#da5258', [0.15, 0.38, 0.218], [0.124, 0.345, 0.073], [0, 0, 0.2]]
    )
  }
  if (style.glasses) face.push(['soft', ink, [0, 0.022, 0.249], [0.05, 0.015, 0.019]])
  if (style.cap)
    face.push(
      ['oval', coat, [0, 0.229, -0.02], [0.61, 0.252, 0.602]],
      ['oval', trim, [0, 0.181, 0.209], [0.57, 0.053, 0.377]]
    )
  const cut = style.haircut
  if (female && cut === 0) {
    locks.push(
      ['oval', hair, [0, 0.171, -0.304], [0.265, 0.256, 0.277]],
      ['oval', hair, [0, -0.036, -0.38], [0.25, 0.539, 0.189], [-0.17, 0, 0]],
      ['oval', coat, [0, 0.191, -0.263], [0.294, 0.088, 0.224]]
    )
  } else if (female && cut === 2) {
    for (const s of sides)
      locks.push(
        ['oval', hair, [s * 0.226, 0.232, -0.106], [0.29, 0.325, 0.32]],
        ['oval', coat, [s * 0.214, 0.135, -0.1], [0.274, 0.068, 0.26]]
      )
  } else if (female || (!male && cut !== 2)) {
    for (let j = -4; j <= 4; j++)
      locks.push([
        'oval',
        hair,
        [j * 0.053, female ? -0.102 : -0.038, -0.191 + j * j * 0.006],
        [0.164, female ? 0.56 : cut === 1 ? 0.47 : 0.383, 0.212],
        [0, 0, 0.064 * j],
      ])
  }
  if (style.bow) {
    for (const s of sides)
      locks.push(['oval', '#f26886', [0.199 + s * 0.07, 0.172, 0.187], [0.17, 0.114, 0.093], [0, 0, s * 0.47]])
    locks.push(['oval', gold, [0.199, 0.172, 0.224], [0.069, 0.085, 0.048]])
  }
  for (const s of sides) {
    face.push(
      ['oval', skin, [s * 0.232, -0.016, 0], [0.084, 0.135, 0.081]],
      ['oval', '#df816d', [s * 0.139, -0.062, 0.204], [0.082, 0.046, 0.019]],
      ['oval', hair, [s * 0.099, 0.078, 0.21], [0.095, male ? 0.026 : 0.014, 0.021], [0, 0, -s * 0.12]]
    )
    if (style.glasses) face.push(['lens', ink, [s * 0.103, 0.024, 0.245], [1, 1, 1]])
    if (female) {
      face.push(['oval', '#ed8c7c', [s * 0.115, -0.058, 0.193], [0.092, 0.046, 0.039]])
      for (const j of [0, 1])
        eyes.push(['oval', ink, [s * (0.124 + 0.01 * j), 0.038 + j * 0.009, 0.219], [0.042, 0.01, 0.012], [0, 0, s * 0.58]])
    }
    eyes.push(
      ['oval', ink, [s * 0.097, 0.013, 0.211], [0.055, 0.079, 0.03]],
      ['oval', 'white', [s * 0.097 - 0.008, 0.027, 0.226], [0.019, 0.021, 0.01]]
    )
    torso.push(
      ['soft', white, [s * 0.052, 0.397, 0.195], [0.015, 0.188, 0.022], [0, 0, s * 0.074]],
      ['soft', trim, [s * 0.159, 0.207, 0.183], [0.015, 0.144, 0.022], [0, 0, s * 0.54]]
    )
    for (let j = 0; j < 7; j++) {
      const a = -0.97 + j * 0.39
      torso.push([
        'oval',
        bag,
        [s * 0.195, 0.314 + 0.236 * Math.cos(a), 0.202 * Math.sin(a)],
        [0.077, 0.16, 0.089],
        [a, 0, 0],
      ])
    }
  }
  for (let i = -2; i <= 2; i++)
    face.push(['oval', ink, [i * 0.022, -0.113 + 0.004 * i * i, 0.212], [0.028, 0.012, 0.015], [0, 0, i * 0.23]])
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.051
    face.push([
      'oval',
      i % 3 ? hair : new T.Color(hair).multiplyScalar(1.24).getStyle(),
      [x, 0.185 - (0.043 * Math.abs(i)) / 4, 0.181 - 0.006 * i * i],
      [male ? 0.139 : 0.113, female ? 0.193 : male ? 0.158 : 0.208, 0.147],
      [0.11, 0, female ? -Math.sign(i) * 0.57 : male ? -0.74 : Math.sin(i) * 0.45],
    ])
    if (female && cut === 1 && Math.abs(i) > 2)
      locks.push(['oval', hair, [Math.sign(x) * 0.223, -0.055, 0.116 - i * i * 0.014], [0.133, 0.54, 0.141]])
    if (male && cut === 0) face.push(['oval', hair, [x, 0.208 - 0.012 * i, 0.059], [0.132, 0.183, 0.335], [0.18, 0, -0.78]])
    if (male && cut === 1)
      face.push([
        'soft',
        hair,
        [x, 0.228 + 0.021 * Math.cos(i * 3), -0.019],
        [0.112, 0.137, 0.344],
        [0.11, 0, 0.28 * Math.sin(i)],
      ])
    if (cut === 2) {
      for (let j = 0; j < 3; j++)
        face.push([
          'oval',
          hair,
          [x, 0.227 + 0.04 * Math.cos(i * 1.8 + j), 0.137 - j * 0.125],
          [0.157, male ? 0.206 : 0.158, 0.158],
        ])
    }
    if (!female && !male && cut === 0)
      locks.push(['oval', hair, [x, 0.144, -0.107], [0.154, 0.254, 0.307], [0.22, 0, Math.sin(i) * 0.68]])
  }
  if (!locks.length) locks.push(['oval', hair, [0, 0.053, -0.158], [0.329, 0.182, 0.178]])
  joint(key + 'locks', locks)
  joint(key + 'face', face)
  joint(key + 'eyes', eyes)
  joint(key + 'torso', torso)
  joint(key + 'arm', [['soft', male ? white : coat, [0, -0.126, 0], [female ? 0.157 : male ? 0.213 : 0.188, 0.339, 0.203]]])
  joint(key + 'forearm', [
    ['leg', coat, [0, -0.106, 0], [0.184, 0.27, 0.182]],
    ['soft', trim, [0, -0.228, 0], [0.159, 0.073, 0.164]],
    ['oval', skin, [0, -0.319, 0.008], [0.143, 0.197, 0.149]],
  ])
  joint(key + 'thigh', [['leg', jean, [0, -0.162, 0], [0.239, 0.401, 0.249]]])
  joint(key + 'shin', [
    ['leg', jean, [0, -0.16, 0], [0.203, 0.37, 0.219]],
    ['soft', '#5a7291', [0, -0.303, 0], [0.184, 0.061, 0.207]],
  ])
  joint(key + 'shoe', [
    ['soft', white, [0, -0.082, 0.049], [0.219, 0.069, 0.367]],
    ['soft', trim, [0, -0.01, 0.029], [0.217, 0.142, 0.321]],
    ['soft', white, [0, -0.025, 0.147], [0.211, 0.1, 0.151]],
    ['soft', coat, [0, 0.045, 0.08], [0.18, 0.034, 0.066]],
  ])
}
const gold = '#f7b450'
const thumbMat = new T.MeshStandardMaterial({ color: '#d79771' })
type AvatarProps = { profile: Profile; local?: boolean; calm: boolean; seasonal: boolean; preview?: Player }
export function StudentAvatar({ profile, local = false, calm, seasonal, preview }: AvatarProps) {
  const { gender, userId } = profile
  const style = styleFor(gender, profile.stylePrefs)
  const key = gender + JSON.stringify(style)
  buildRig(key, gender, style)
  useEffect(() => {
    users.set(key, (users.get(key) ?? 0) + 1)
    return () => {
      users.set(key, (users.get(key) ?? 1) - 1)
      queueMicrotask(() => {
        if (users.get(key) !== 0) return
        users.delete(key)
        for (const [name, geometry] of cache)
          if (name.startsWith(key)) {
            geometry.dispose()
            cache.delete(name)
          }
      })
    }
  }, [key])
  const locks = useRef<T.Group>(null!),
    thumb = useRef<T.Group>(null!)
  const model = useRef<T.Group>(null!),
    hips = useRef<T.Group>(null!),
    neck = useRef<T.Group>(null!),
    eyes = useRef<T.Mesh>(null!),
    shadow = useRef<T.Mesh>(null!)
  const arms = useRef<T.Group[]>([]),
    elbows = useRef<T.Group[]>([]),
    legs = useRef<T.Group[]>([]),
    knees = useRef<T.Group[]>([]),
    shoes = useRef<T.Group[]>([])
  const state = useRef({
    last: null as Player | null,
    target: new T.Vector3(),
    facing: new T.Quaternion(),
    height: 0,
    phase: 0,
    speed: 0,
    blink: 0,
    glance: 0,
    look: 0,
  })
  const sameTable = usePlaygroundStore(
    (s) =>
      s.world.groups.find(
        (g) =>
          g.members.some((m) => m.id === userId && m.seat !== null) &&
          g.members.some((m) => m.id === worldFrame.local?.userId && m.seat !== null)
      )?.id
  )
  const bubble = usePlaygroundStore((s) =>
    s.world.messages.find((m) => m.senderId === userId && (!m.groupId || m.groupId === sameTable))
  )
  const friend = usePlaygroundStore((s) => s.world.contacts.some((c) => c.id === userId && c.relationship === 'friend'))
  const marked = usePlaygroundStore((s) => s.marker === userId)
  useFrame(({ clock }, delta) => {
    const remote = worldFrame.remotes.get(userId)
    const actor = preview ?? (local ? worldFrame.local : remote)
    if (!actor) return
    const dt = Math.min(0.08, delta),
      ease = 1 - Math.exp(-dt * 13),
      t = clock.elapsedTime,
      st = state.current,
      root = model.current
    const mode = actor.animState,
      emote = actor.emote && Date.now() - (actor.emoteAt ?? 0) < 3500 ? actor.emote : null,
      resting = emote === 'Sit / Relax' && !actor.seatId,
      sit = mode === 'sit' || resting,
      jump = mode === 'jump'
    const [x, y, z] = actor.position
    st.target.set(x, sit ? 0 : y, z)
    st.facing.setFromAxisAngle(upAxis, actor.rotationY)
    if (!st.last || root.position.distanceToSquared(st.target) > 64) {
      root.position.copy(st.target)
      root.quaternion.copy(st.facing)
      st.height = st.target.y
    }
    st.last = actor
    const px = root.position.x,
      pz = root.position.z
    root.position.copy(st.target)
    const ground = surfaceHeight(root.position.x, root.position.z) + 0.072
    st.height = root.position.y
    root.position.y += ground
    shadow.current.position.set(root.position.x, ground + 0.009, root.position.z)
    const speed = actor.speed ?? Math.min(7, Math.hypot(root.position.x - px, root.position.z - pz) / Math.max(0.001, dt))
    const gait = mode === 'run' ? Math.min(7, speed * 1.08) : mode === 'walk' ? Math.min(4.5, speed) : 0
    st.speed += ((sit || jump ? 0 : gait) - st.speed) * ease
    st.phase += dt * st.speed * 2.05
    const stride = Math.min(1, st.speed / 6.3),
      swing = Math.sin(st.phase) * stride
    if (!local && !preview) root.quaternion.copy(st.facing)
    else root.quaternion.slerp(st.facing, ease)
    for (const knee of knees.current) knee.scale.y = sit && !resting ? (actor.seatedGroupId ? 1.16 : 1.39) : 1
    const dance = emote === 'Dance',
      clap = emote === 'Clap',
      cheer = emote === 'Cheer',
      thumbs = emote === 'Thumbs up'
    const bounce = calm ? 0.35 : 1
    const beat = Math.sin(t * 6)
    thumb.current.visible = thumbs
    locks.current.rotation.x =
      (0.085 * Math.sin(st.phase + 1) * stride + (jump ? 0.2 : 0) + Math.sin(t * 2) * 0.027) * bounce
    locks.current.rotation.z = Math.sin(t * 3.1) * (0.04 + stride * 0.12) * bounce
    hips.current.rotation.z =
      (dance ? 0.18 * beat : Math.sin(t * 1.75) * 0.013 + stride * 0.043 * Math.sin(st.phase)) * bounce
    hips.current.rotation.y = dance ? Math.sin(t * 4) * 0.33 * bounce : 0
    hips.current.position.y +=
      ((resting
        ? 0.105
        : sit
          ? actor.seatedGroupId
            ? 0.536
            : 0.63
          : 0.792 +
            Math.abs(swing) * (gender === 'female' ? 0.075 : 0.06) +
            Math.sin(t * 2) * 0.008 +
            (dance || cheer ? Math.abs(beat) * 0.13 * bounce : 0)) -
        hips.current.position.y) *
      ease
    hips.current.rotation.x = stride * 0.11 + (sit ? 0.08 : 0)
    if (t > st.glance) {
      st.glance = t + 0.28
      st.look = 0
      let nearest = 8.001
      const current = Date.now()
      for (const message of usePlaygroundStore.getState().world.messages) {
        if (message.senderId === userId || current - message.sentAt > 4400) continue
        const speaker =
          message.senderId === worldFrame.local?.userId ? worldFrame.local : worldFrame.remotes.get(message.senderId)
        if (!speaker) continue
        const dx = speaker.position[0] - x,
          dz = speaker.position[2] - z
        const d = Math.hypot(dx, dz, speaker.position[1] - y)
        if (d >= nearest) continue
        nearest = d
        const a = Math.atan2(dx, dz) - 2 * Math.atan2(root.quaternion.y, root.quaternion.w)
        st.look = T.MathUtils.clamp(Math.atan2(Math.sin(a), Math.cos(a)), -0.64, 0.64)
      }
    }
    neck.current.rotation.y +=
      ((st.look + Math.sin(t * 1.37 + userId.length) * 0.072) * bounce - neck.current.rotation.y) * ease
    if (t > st.blink + 0.09) st.blink = t + 3 + Math.random() * 1.9
    eyes.current.scale.y = T.MathUtils.clamp(Math.abs(st.blink - t) * 13, 0.06, 1)
    for (let i = 0; i < 2; i++) {
      const s = sides[i],
        step = swing * s,
        wave = (emote === 'Wave' || mode === 'wave' || (mode === 'interact' && !emote)) && i === 1
      const damp = (joint: T.Group, a: number) => {
        joint.rotation.x += (a - joint.rotation.x) * ease
      }
      damp(legs.current[i], resting ? -1.46 : sit ? -1.49 : jump ? -0.54 + 0.25 * s : step * 0.85 - 0.14 * stride)
      damp(knees.current[i], resting ? 0.12 : sit ? 1.51 : jump ? 0.84 : Math.max(0, Math.cos(st.phase) * s) * stride * 0.92)
      damp(shoes.current[i], jump ? 0.25 : -Math.max(0, step) * 0.31)
      damp(
        arms.current[i],
        clap
          ? -1
          : thumbs && i === 1
            ? -0.82
            : cheer
              ? -0.32
              : dance
                ? -1 + s * 0.54 * beat
                : sit
                  ? -0.67
                  : jump
                    ? -1.12
                    : -step * 0.71
      )
      damp(elbows.current[i], clap ? -0.58 : thumbs && i === 1 ? -1.17 : wave ? -0.29 : sit ? -0.62 : -0.12 - 0.72 * stride)
      const lift = wave
        ? 2.51 + Math.sin(t * 8) * 0.3 * bounce
        : cheer
          ? s * 2.6
          : dance
            ? s * (1.4 + 0.64 * beat * bounce)
            : clap
              ? -s * (0.28 + 0.22 * Math.sin(t * 12))
              : s * (jump ? 0.92 : 0.149)
      arms.current[i].rotation.z += (lift - arms.current[i].rotation.z) * ease
      arms.current[i].rotation.y += ((clap ? -s * 0.35 : 0) - arms.current[i].rotation.y) * ease
    }
    if (label.current)
      label.current.position.y =
        hips.current.position.y +
        0.828 +
        (gender === 'female' && style.haircut === 2 ? 0.405 : style.cap ? 0.36 : 0.31) +
        0.36
  }, -1)
  const label = useRef<T.Group>(null)
  const part = (name: string, fabric = false) => (
    <mesh
      frustumCulled={false}
      geometry={cache.get(key + name)}
      material={fabric ? cloth : palette}
      castShadow={local || name === 'torso' || name === 'face'}
    />
  )
  return (
    <>
      <group frustumCulled={false} ref={model} position-y={-10} dispose={null}>
        <group frustumCulled={false} ref={hips} position-y={0.792}>
          <group frustumCulled={false}>
            {part('torso', true)}
            <group frustumCulled={false} ref={neck} position-y={0.589}>
              <group frustumCulled={false} position-y={0.239}>
                {part('face')}
                <group frustumCulled={false} ref={locks}>
                  {part('locks')}
                </group>
                <mesh frustumCulled={false} ref={eyes} geometry={cache.get(key + 'eyes')} material={palette} />
              </group>
            </group>
            {sides.map((s, i) => (
              <group
                frustumCulled={false}
                key={s}
                ref={(g) => {
                  if (g) arms.current[i] = g
                }}
                position={[s * (gender === 'female' ? 0.279 : gender === 'male' ? 0.344 : 0.318), 0.452, 0]}
              >
                {part('arm', true)}
                <group
                  frustumCulled={false}
                  ref={(g) => {
                    if (g) elbows.current[i] = g
                  }}
                  position-y={-0.27}
                >
                  {part('forearm', true)}
                  {i === 1 && (
                    <group frustumCulled={false} ref={thumb} visible={false} position={[-0.064, -0.315, 0.055]}>
                      <mesh
                        frustumCulled={false}
                        geometry={parts.oval}
                        scale={[0.064, 0.158, 0.062]}
                        material={thumbMat}
                        rotation-z={-0.46}
                      />
                    </group>
                  )}
                </group>
              </group>
            ))}
          </group>
          {sides.map((s, i) => (
            <group
              frustumCulled={false}
              key={s}
              ref={(g) => {
                if (g) legs.current[i] = g
              }}
              position={[s * 0.128, 0, 0]}
            >
              {part('thigh', true)}
              <group
                frustumCulled={false}
                ref={(g) => {
                  if (g) knees.current[i] = g
                }}
                position-y={-0.34}
              >
                {part('shin', true)}
                <group
                  frustumCulled={false}
                  ref={(g) => {
                    if (g) shoes.current[i] = g
                  }}
                  position-y={-0.334}
                  scale={gender === 'female' ? 0.9 : gender === 'male' ? 1.07 : 1}
                >
                  {part('shoe')}
                </group>
              </group>
            </group>
          ))}
        </group>
        <group ref={label} position-y={2.29}>
          <SceneLabel
            actorId={userId}
            position={[0, 0, 0]}
            text={profile.displayName.trim().split(/\s+/)[0] + (local ? ' (You)' : '')}
            detail={'Lv.' + profile.level}
            kind={local ? 'local' : friend ? 'friend' : 'player'}
            marked={marked}
            sameTable={!!sameTable}
            bubble={bubble?.body}
            bubbleUntil={bubble ? bubble.sentAt + 5000 : undefined}
          />
        </group>
      </group>
      <mesh frustumCulled={false} ref={shadow} rotation-x={-Math.PI / 2} material={contact}>
        <planeGeometry args={[1.41, 1.03]} />
      </mesh>
      {profile.petType && profile.petNickname && (
        <PetCompanion
          key={profile.petType}
          pet={profile.petType}
          nickname={profile.petNickname}
          id={userId}
          local={local}
          calm={calm}
          seasonal={seasonal}
        />
      )}
    </>
  )
}
