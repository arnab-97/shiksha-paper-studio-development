'use client'

import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Player, Point, Profile } from '@/lib/playground/types'
import { surfaceHeight } from '@/lib/playground/collision'
import { usePlaygroundStore, worldFrame } from '@/lib/playground/store'
import { finish, radial } from './campusMaterials'
import { PetCompanion } from './PetCompanion'
import { SceneLabel } from './SceneLabel'

const parts = {
  oval: new T.SphereGeometry(0.5, 12, 9),
  soft: new RoundedBoxGeometry(1, 1, 1, 2, 0.28),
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
function buildRig(gender: Profile['gender']) {
  if (cache.has(gender + 'face')) return
  const female = gender === 'female',
    male = gender === 'male'
  const skin = female ? '#de9f74' : male ? '#ca885d' : '#af704b'
  const hair = female ? '#542f28' : male ? '#272236' : '#37242a',
    ink = '#251d29'
  const coat = female ? '#f18365' : male ? '#7385e1' : '#36a99d',
    trim = female ? '#b95347' : male ? '#3a458c' : '#196868'
  const bag = '#294967',
    jean = '#394e74',
    white = '#fff6dc'
  const face: Piece[] = [
    ['soft', skin, [0, 0, 0], [0.468, 0.443, 0.424]],
    ['oval', skin, [0, -0.032, 0.211], [0.059, 0.058, 0.052]],
    ['oval', hair, [0, 0.16, -0.032], [0.54, 0.246, 0.49]],
    ['soft', hair, [0, 0.05, -0.144], [0.495, 0.388, 0.207]],
  ]
  const eyes: Piece[] = [],
    torso: Piece[] = [
      ['soft', coat, [0, 0.265, 0], [0.536, 0.599, 0.366]],
      ['oval', coat, [0, 0.495, -0.108], [0.618, 0.264, 0.415]],
      ['oval', trim, [0, 0.537, -0.107], [0.49, 0.18, 0.362]],
      ['leg', skin, [0, 0.585, 0], [0.202, 0.19, 0.205]],
      ['soft', bag, [0, 0.257, -0.236], [0.448, 0.5, 0.219]],
      ['soft', '#42658b', [0, 0.177, -0.351], [0.37, 0.212, 0.103]],
      ['soft', gold, [0, 0.257, -0.407], [0.274, 0.019, 0.012]],
      ['soft', trim, [0, 0.143, 0.187], [0.355, 0.022, 0.012]],
      ['soft', trim, [0, 0.004, 0], [0.525, 0.083, 0.36]],
    ]
  if (female) face.push(['soft', hair, [0, -0.133, -0.18], [0.511, 0.56, 0.24]])
  for (const s of sides) {
    face.push(
      ['oval', skin, [s * 0.232, -0.016, 0], [0.084, 0.135, 0.081]],
      ['oval', '#df816d', [s * 0.139, -0.062, 0.204], [0.082, 0.046, 0.019]],
      ['oval', hair, [s * 0.099, 0.078, 0.21], [0.095, 0.018, 0.021], [0, 0, -s * 0.12]]
    )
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
      torso.push(['oval', bag, [s * 0.195, 0.314 + 0.236 * Math.cos(a), 0.202 * Math.sin(a)], [0.077, 0.16, 0.089], [a, 0, 0]])
    }
  }
  for (let i = -2; i <= 2; i++)
    face.push(['oval', ink, [i * 0.022, -0.113 + 0.004 * i * i, 0.212], [0.028, 0.012, 0.015], [0, 0, i * 0.23]])
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.051
    face.push([
      'oval',
      i % 3 ? hair : female ? '#6e4132' : '#44303c',
      [x, 0.185 - (0.043 * Math.abs(i)) / 4, 0.181 - 0.006 * i * i],
      [male ? 0.139 : 0.113, female ? 0.193 : male ? 0.158 : 0.208, 0.147],
      [0.11, 0, female ? -Math.sign(i) * 0.57 : male ? -0.74 : Math.sin(i) * 0.45],
    ])
    if (female && Math.abs(i) > 2)
      face.push(['oval', hair, [Math.sign(x) * 0.22, -0.055, 0.11 - i * i * 0.014], [0.106, 0.57, 0.132]])
  }
  joint(gender + 'face', face)
  joint(gender + 'eyes', eyes)
  joint(gender + 'torso', torso)
  joint(gender + 'arm', [['soft', coat, [0, -0.126, 0], [0.185, 0.339, 0.203]]])
  joint(gender + 'forearm', [
    ['leg', coat, [0, -0.106, 0], [0.184, 0.27, 0.182]],
    ['soft', trim, [0, -0.228, 0], [0.159, 0.073, 0.164]],
    ['oval', skin, [0, -0.319, 0.008], [0.143, 0.197, 0.149]],
  ])
  joint(gender + 'thigh', [['leg', jean, [0, -0.162, 0], [0.239, 0.401, 0.249]]])
  joint(gender + 'shin', [
    ['leg', '#42597a', [0, -0.16, 0], [0.203, 0.37, 0.219]],
    ['soft', '#5a7291', [0, -0.303, 0], [0.184, 0.061, 0.207]],
  ])
  joint(gender + 'shoe', [
    ['soft', white, [0, -0.082, 0.049], [0.219, 0.069, 0.367]],
    ['soft', trim, [0, -0.01, 0.029], [0.217, 0.142, 0.321]],
    ['soft', white, [0, -0.025, 0.147], [0.211, 0.1, 0.151]],
    ['soft', coat, [0, 0.045, 0.08], [0.18, 0.034, 0.066]],
  ])
}
const gold = '#f7b450'
type AvatarProps = { profile: Profile; local?: boolean; calm: boolean; seasonal: boolean; preview?: Player }
export function StudentAvatar({ profile, local = false, calm, seasonal, preview }: AvatarProps) {
  const { gender, userId } = profile
  buildRig(gender)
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
    arrival: 0,
    span: 0,
    from: new T.Vector3(),
    target: new T.Vector3(),
    phase: 0,
    speed: 0,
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
    const actor = preview ?? (local ? worldFrame.local : worldFrame.remotes.get(userId))
    if (!actor) return
    const dt = Math.min(0.08, delta),
      ease = 1 - Math.exp(-dt * 13),
      t = clock.elapsedTime,
      st = state.current,
      root = model.current
    const mode = actor.animState,
      sit = mode === 'sit',
      jump = mode === 'jump'
    const [x, y, z] = actor.position,
      now = performance.now()
    st.target.set(x, sit ? 0 : y, z)
    if (!st.last || root.position.distanceToSquared(st.target) > 49) {
      root.position.copy(st.target)
      root.rotation.y = actor.rotationY
    }
    if (actor !== st.last) {
      st.span = T.MathUtils.clamp(now - st.arrival, 45, 205)
      st.arrival = now
      st.from.copy(root.position)
      st.last = actor
    }
    const px = root.position.x,
      pz = root.position.z
    if (local || preview) root.position.copy(st.target)
    else root.position.lerpVectors(st.from, st.target, Math.min(1, (now - st.arrival) / st.span))
    const ground = surfaceHeight(root.position.x, root.position.z) + 0.072
    root.position.y = ground + (sit ? 0 : y)
    shadow.current.position.set(root.position.x, ground + 0.009, root.position.z)
    const speed = Math.min(7, Math.hypot(root.position.x - px, root.position.z - pz) / Math.max(0.001, dt))
    st.speed += ((sit || jump ? 0 : speed) - st.speed) * ease
    st.phase += dt * (4 + st.speed * 1.28)
    const stride = Math.min(1, st.speed / 6.3),
      swing = Math.sin(st.phase) * stride
    root.rotation.y += Math.atan2(Math.sin(actor.rotationY - root.rotation.y), Math.cos(actor.rotationY - root.rotation.y)) * ease
    hips.current.position.y +=
      ((sit ? 0.536 : 0.792 + Math.abs(swing) * 0.06 + Math.sin(t * 2) * 0.008) - hips.current.position.y) * ease
    hips.current.rotation.x = stride * 0.11 + (sit ? 0.08 : 0)
    neck.current.rotation.y = Math.sin(t * 1.37 + userId.length) * 0.09 * (calm ? 0.36 : 1)
    eyes.current.scale.y = Math.max(0.06, Math.min(1, Math.abs(((t + userId.length * 0.43) % 4.32) - 2) * 14))
    for (let i = 0; i < 2; i++) {
      const s = sides[i],
        step = swing * s,
        wave = mode === 'wave' && i === 1
      const damp = (joint: T.Group, a: number) => {
        joint.rotation.x += (a - joint.rotation.x) * ease
      }
      damp(legs.current[i], sit ? -1.49 : jump ? -0.54 + 0.25 * s : step * 0.85 - 0.14 * stride)
      damp(knees.current[i], sit ? 1.51 : jump ? 0.84 : Math.max(0, Math.cos(st.phase) * s) * stride * 0.92)
      damp(shoes.current[i], jump ? 0.25 : -Math.max(0, step) * 0.31)
      damp(arms.current[i], sit ? -0.67 : jump ? -1.12 : -step * 0.71)
      damp(elbows.current[i], wave ? -0.29 : sit ? -0.62 : -0.12 - 0.72 * stride)
      arms.current[i].rotation.z +=
        ((wave ? 2.51 + Math.sin(t * 8) * 0.3 : s * (jump ? 0.92 : 0.149)) - arms.current[i].rotation.z) * ease
    }
  })
  const part = (name: string, fabric = false) => (
    <mesh
      geometry={cache.get(gender + name)}
      material={fabric ? cloth : palette}
      castShadow={local || name === 'torso' || name === 'face'}
    />
  )
  return (
    <>
      <group ref={model} position-y={-10} dispose={null}>
        <group ref={hips} position-y={0.792}>
          <group>
            {part('torso', true)}
            <group ref={neck} position-y={0.589}>
              <group position-y={0.239}>
                {part('face')}
                <mesh ref={eyes} geometry={cache.get(gender + 'eyes')} material={palette} />
              </group>
            </group>
            {sides.map((s, i) => (
              <group
                key={s}
                ref={(g) => {
                  if (g) arms.current[i] = g
                }}
                position={[s * 0.318, 0.452, 0]}
              >
                {part('arm', true)}
                <group
                  ref={(g) => {
                    if (g) elbows.current[i] = g
                  }}
                  position-y={-0.27}
                >
                  {part('forearm', true)}
                </group>
              </group>
            ))}
          </group>
          {sides.map((s, i) => (
            <group
              key={s}
              ref={(g) => {
                if (g) legs.current[i] = g
              }}
              position={[s * 0.128, 0, 0]}
            >
              {part('thigh', true)}
              <group
                ref={(g) => {
                  if (g) knees.current[i] = g
                }}
                position-y={-0.34}
              >
                {part('shin', true)}
                <group
                  ref={(g) => {
                    if (g) shoes.current[i] = g
                  }}
                  position-y={-0.334}
                >
                  {part('shoe')}
                </group>
              </group>
            </group>
          ))}
        </group>
        <SceneLabel
          position={[0, 2.21, 0]}
          text={profile.displayName.trim().split(/\s+/)[0] + (local ? ' (You)' : '')}
          detail={'Lv.' + profile.level}
          kind={local ? 'local' : friend ? 'friend' : 'player'}
          marked={marked}
          sameTable={!!sameTable}
          bubble={bubble?.body}
          bubbleUntil={bubble ? bubble.sentAt + 5000 : undefined}
        />
      </group>
      <mesh ref={shadow} rotation-x={-Math.PI / 2} material={contact}>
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
