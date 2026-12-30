'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { Shape, SphereGeometry, type Group, type OrthographicCamera } from 'three'
import { buddies, type BuddyId } from './pip-buddies'
import type { BuddyJourney } from './pip-perches'
import { actionLength, blendBuddyPose, buddyPose, isRestingBuddy, unit, type AnimalPose, type BuddyState } from './pip-motion'

export type PoseProps = { id: BuddyId; reducedMotion: boolean; peeking: boolean; journey: BuddyJourney | null; state: BuddyState; revision: number; newYear: boolean; active: boolean }

type Vec3 = [number, number, number]
const ink = '#2d2230'
const light = '#fff5e5'
const ribbon = '#4864ac'
const cheek = '#e99387'
const sides = [-1, 1] as const
const ball = new SphereGeometry(1, 32, 22)
const ear = new Shape()
ear.moveTo(-0.28, -0.16)
ear.quadraticCurveTo(-0.25, 0.30, -0.05, 0.53)
ear.quadraticCurveTo(0, 0.59, 0.06, 0.53)
ear.quadraticCurveTo(0.25, 0.25, 0.29, -0.18)
ear.quadraticCurveTo(0.04, -0.32, -0.28, -0.16)
const bevel = { depth: 0.12, bevelEnabled: true, bevelSize: 0.058, bevelThickness: 0.055, bevelSegments: 6, curveSegments: 20, steps: 1 }

function Clay({ at, size, color, turn, polish = 0.48 }: { at: Vec3; size: Vec3; color: string; turn?: Vec3; polish?: number }) {
  return <mesh position={at} rotation={turn} scale={size}>
    <primitive object={ball} attach="geometry" />
    <meshStandardMaterial color={color} roughness={polish} />
  </mesh>
}

function FoxEar({ side, coat, soft }: { side: number; coat: string; soft: string }) {
  return <group position={[side * 0.62, 0.99, -0.04]} rotation={[0, side * 0.14, -side * 0.28]}>
    <mesh><extrudeGeometry args={[ear, bevel]} /><meshStandardMaterial color={coat} roughness={0.57} /></mesh>
    <mesh position={[0, 0.03, 0.135]} scale={[0.58, 0.67, 0.38]}>
      <extrudeGeometry args={[ear, bevel]} /><meshStandardMaterial color={soft} roughness={0.64} />
    </mesh>
  </group>
}

const foxTailSegments = 12
function foxTailPoint(t: number, curl: number, wag: number): Vec3 {
  const angle = t * Math.PI * 1.9
  const straight = 1 - curl
  return [
    (.81 + .33 * Math.sin(t * Math.PI * .88) + wag * .38 * t) * straight + (.05 + (.76 - t * .18) * Math.cos(angle)) * curl,
    (-.87 + 1.48 * t - .19 * t * t) * straight + (-.84 - (.43 - t * .08) * Math.sin(angle)) * curl,
    (-.28 + wag * .35 * t) * straight + (-.28 + t * 1.1) * curl,
  ]
}

function Animal({ id, reducedMotion, peeking, journey, state, revision, newYear, active }: PoseProps) {
  const body = useRef<Group>(null)
  const feet = useRef<Group>(null)
  const arms = useRef<Group>(null)
  const wings = useRef<Group>(null)
  const tail = useRef<Group>(null)
  const ripple = useRef<Group>(null)
  const head = useRef<Group>(null)
  const ears = useRef<Group>(null)
  const eyes = useRef<Group>(null)
  const nose = useRef<Group>(null)
  const playhead = useRef<{ started: number | null; from: AnimalPose | null; shown: AnimalPose | null }>({ started: null, from: null, shown: null })
  const invalidate = useThree(store => store.invalidate)
  const { coat, soft, accent } = buddies[id]
  const owl = id === 'owl', rabbit = id === 'rabbit', otter = id === 'otter', puppy = id === 'puppy'
  const focused = state === 'exam_focus'

  useLayoutEffect(() => {
    playhead.current.started = null
    invalidate()
  }, [invalidate, active, reducedMotion, journey, peeking, state, revision])

  useFrame(({ clock }) => {
    if (!body.current || !head.current || !ears.current || !eyes.current || !active) return
    const play = playhead.current
    if (play.started === null) {
      play.started = clock.elapsedTime
      play.from = play.shown
    }
    const elapsed = clock.elapsedTime - play.started
    const t = reducedMotion || !journey ? 1 : unit(journey.progress())
    const seconds = reducedMotion ? state === 'petted' ? .36 : 0 : elapsed
    const next = buddyPose(id, state, seconds, t, journey?.direction ?? 1, reducedMotion, journey ? journey.duration / 1000 : undefined)
    if (peeking && state === 'idle' && !journey) next.headYaw -= .21
    const blendTime = isRestingBuddy(state) ? .48 : state === 'landing' ? .07 : journey ? .12 : .22
    const p = play.from && !reducedMotion ? blendBuddyPose(play.from, next, elapsed / blendTime) : next
    play.shown = p
    body.current.rotation.set(p.pitch, p.yaw, p.roll)
    body.current.scale.set(p.width, p.height, 1)
    body.current.position.set(p.x, p.y + (p.height - 1) * 1.28, 0)
    head.current.position.set(.095 + p.headX, p.headY, 0)
    head.current.rotation.set(p.headPitch, p.headYaw, p.headRoll)
    ears.current.children.forEach((joint, i) => joint.rotation.set(p.earPitch, 0, p.earRoll * sides[i]))
    eyes.current.scale.y = p.eyeOpen
    eyes.current.position.set(p.eyeX, .445 + p.eyeY, 0)
    if (nose.current) nose.current.position.y = p.nose
    wings.current?.children.forEach((wing, i) => {
      wing.rotation.set(-p.tuck * (i === 0 ? 1.5 : .42), 0, sides[i] * (.1 + p.wing - p.tuck * (i === 0 ? .55 : .18)))
    })
    feet.current?.children.forEach((foot, i) => {
      const swing = p.hind * sides[i] + p.hindBoth
      foot.position.y = -.93 + .19 * p.tuck + .09 * Math.abs(swing)
      foot.position.z = -.17 * p.tuck
      foot.rotation.x = swing + .26 * p.tuck
    })
    arms.current?.children.forEach((arm, i) => {
      arm.rotation.x = p.front * sides[i] + p.frontBoth
      arm.rotation.z = (otter ? p.front * .66 : 0) * sides[i] + sides[i] * .37 * p.tuck
    })
    if (id === 'fox') {
      tail.current?.children.forEach((segment, i) => {
        const step = i / (foxTailSegments - 1)
        const at = foxTailPoint(step, p.curl, p.tail)
        const before = foxTailPoint(Math.max(0, step - .035), p.curl, p.tail)
        const after = foxTailPoint(Math.min(1, step + .035), p.curl, p.tail)
        segment.position.set(...at)
        segment.rotation.z = Math.atan2(before[0] - after[0], after[1] - before[1])
      })
    } else if (tail.current) {
      tail.current.rotation.y = p.tail
      tail.current.rotation.z = (otter ? -1.1 : -.92) + p.tail * .36
    }
    if (ripple.current) {
      ripple.current.visible = p.ripple > 0 && p.ripple < 1
      ripple.current.scale.setScalar(.65 + p.ripple * .8)
      const material = ripple.current.children[0] as { material?: { opacity: number } }
      if (material.material) material.material.opacity = (1 - p.ripple) * .43
    }
    const duration = state in actionLength ? actionLength[state as keyof typeof actionLength] / 1000 : Infinity
    if (!reducedMotion && (elapsed < duration || t < 1)) invalidate()
  })

  return <group>
    {otter && <group ref={ripple} position={[0, -1.25, .38]} rotation={[-1.04, 0, 0]} visible={false}>
      <mesh><torusGeometry args={[.87, .023, 8, 46]} /><meshBasicMaterial color="#8dc8e4" transparent opacity={0} depthWrite={false} /></mesh>
    </group>}
    <group ref={body}>
    <group ref={feet}>{sides.map(side => <group key={side} position={[.1 + side * .31, -.93, 0]}>
      <Clay at={[0, -.28, .21]} size={[.21, .13, rabbit ? .32 : .26]} color={owl ? accent : soft} />
      {owl && [-1, 0, 1].map(toe => <Clay key={toe} at={[toe * .105, -.30, .39]} size={[.052, .06, .10]} color={accent} />)}
    </group>)}</group>
    {otter && <group ref={tail} position={[.58, -1.05, -.28]} rotation={[0, 0, -1.1]}>
      <Clay at={[0, .34, 0]} size={[.17, .53, .15]} color={coat} />
    </group>}
    {rabbit && <Clay at={[.56, -1.03, -.37]} size={[.25, .23, .21]} color={soft} />}
    {owl && <group ref={wings}>{sides.map(side => <group key={side} position={[.1 + side * .5, -.44, .16]}>
      <Clay at={[side * .11, -.28, 0]} size={[.22,.46,.16]} turn={[0,0,side * .22]} color={coat} />
      {[0,1,2].map(n => <Clay key={n} at={[side * (.02 + .1*n), -.53 + n*.035, .07]} size={[.08,.23,.09]} color={n === 1 ? accent : coat} />)}
    </group>)}</group>}
    {id === 'fox' && <group ref={tail}>
      {Array.from({ length: foxTailSegments }, (_, i) => {
        const t = i / (foxTailSegments - 1)
        const width = .13 + .12 * Math.sin(Math.PI * t) - .06 * t ** 4
        return <group key={i} position={foxTailPoint(t, 0, 0)}>
          <Clay at={[0, 0, 0]} size={[width, width + .05, width * .88]} color={t > .73 ? soft : coat} />
        </group>
      })}
    </group>}
    {puppy && <group ref={tail} position={[.64, -.85, -.22]}>
      <Clay at={[0, .28, 0]} size={[.14, .39, .14]} color={accent} />
      <Clay at={[0, .53, .01]} size={[.108, .14, .11]} color={soft} />
    </group>}
    <Clay at={[0.13, -0.46, 0.06]} size={[0.365, 0.29, 0.36]} color={coat} />
    <Clay at={[0.13, -0.78, -0.1]} size={[0.68, 0.52, 0.44]} color={coat} />
    <Clay at={[0.14, -0.84, 0.253]} size={[0.46, 0.39, 0.17]} color={soft} />
    <Clay at={[0.16, -0.62, 0.28]} size={[0.56, 0.128, 0.18]} color={newYear ? '#e0bd68' : focused && puppy ? '#397860' : ribbon} turn={[0, 0, -0.07]} />
    <Clay at={[0.42, -0.76, 0.435]} size={[0.15, focused && puppy ? .28 : .214, 0.067]} color={newYear ? '#e0bd68' : focused && puppy ? '#397860' : ribbon} turn={[0, 0, 0.54]} />
    <Clay at={[0.365, -0.67, 0.48]} size={[0.073, 0.065, 0.031]} color={light} />

    <group position={[0.095, 0, 0]} ref={head}>
      <group ref={ears}>
        {sides.map(side => {
          const pivot: Vec3 = rabbit ? [side * .36, .72, -.05] : puppy ? [side * .69, .72, .04] : [side * .59, .79, 0]
          return <group key={side} position={pivot}>
            <group position={[-pivot[0], -pivot[1], -pivot[2]]}>
              {id === 'fox' && <FoxEar side={side} coat={coat} soft={soft} />}
              {puppy && <Clay at={[side * .75, .47, .04]} size={[.25, .53, .24]} turn={[0, 0, side * .28]} color={accent} />}
              {rabbit && <>
                <Clay at={[side * 0.42, 1.01, -0.07]} size={[0.225, side > 0 ? 0.64 : 0.59, 0.20]} color={coat} turn={[0, 0, side * -0.24]} />
                <Clay at={[side * 0.45, 1.11, 0.083]} size={[0.137, 0.44, 0.075]} color={soft} turn={[0, 0, side * -0.24]} />
              </>}
              {owl && <Clay at={[side * 0.61, 0.88, -0.055]} size={[0.23, 0.32, 0.26]} color={coat} turn={[0, 0, side * -0.49]} />}
              {otter && <>
                <Clay at={[side * 0.79, 0.68, 0]} size={[0.245, 0.247, 0.2]} color={coat} />
                <Clay at={[side * 0.81, 0.70, 0.164]} size={[0.139, 0.15, 0.064]} color={accent} />
              </>}
            </group>
          </group>
        })}
      </group>
      <Clay at={[0, 0.334, 0]} size={[otter ? 0.95 : 0.88, owl ? 0.74 : 0.67, 0.57]} color={coat} />
      {newYear && <group position={[rabbit ? .20 : -.18, .99, .15]} rotation={[0, 0, .32]} scale={rabbit ? .69 : .84}>
        <mesh position={[0, .20, 0]} rotation={[0, 0, .12]}><coneGeometry args={[.38, .64, 5]} /><meshStandardMaterial color="#8997e9" roughness={.58} /></mesh>
        <Clay at={[0, -.105, .02]} size={[.40, .067, .30]} color="#e9c76d" />
        <Clay at={[.08, .535, 0]} size={[.075, .075, .075]} color={light} />
        <Clay at={[.12, .28, .27]} size={[.035, .035, .025]} color="#e9c76d" />
      </group>}
      {puppy && <Clay at={[0, .09, .479]} size={[.40, .252, .20]} color={soft} />}
      {owl && focused && <group position={[0, .445, .66]}>
        {sides.map(side => <mesh key={side} position={[side * .33, 0, 0]}><torusGeometry args={[.225, .021, 8, 36]} /><meshStandardMaterial color={ink} /></mesh>)}
        <Clay at={[0, .035, .006]} size={[.12, .025, .022]} color={ink} />
      </group>}
      {sides.map(side => <group key={side}>
        {id === 'fox' && <Clay at={[side * 0.405, 0.10, 0.392]} size={[0.435, 0.286, 0.224]} color={soft} turn={[0, 0, side * 0.42]} />}
        {owl && <Clay at={[side * 0.33, 0.40, 0.424]} size={[0.393, 0.405, 0.162]} color={soft} turn={[0, 0, side * 0.20]} />}
        {otter && <Clay at={[side * 0.205, 0.069, 0.485]} size={[0.325, 0.268, 0.176]} color={soft} />}
        {!owl && <Clay at={[side * 0.548, 0.159, 0.531]} size={[0.117, 0.065, 0.035]} color={cheek} turn={[0, 0, side * -0.14]} />}
        {!owl && <Clay at={[side * 0.336, 0.691, 0.431]} size={[0.095, 0.025, 0.038]} color={accent} turn={[0, 0, side * -0.19]} />}
        {otter && [0, 1, 2].map(i => <Clay key={i} at={[side * 0.565, 0.075 + i * 0.065, 0.56]} size={[0.181, 0.009, 0.013]} color={ink} turn={[0, 0, side * (i - 1) * 0.15]} />)}
      </group>)}
      <group ref={eyes} position={[0, 0.445, 0]}>
        {sides.map(side => <group key={side} position={[side * 0.33, 0, 0]}>
          {owl && <Clay at={[0, 0, 0.559]} size={[0.218, 0.244, 0.072]} color={accent} />}
          <Clay at={[0, 0, owl ? 0.61 : 0.519]} size={owl ? [0.143, 0.174, 0.071] : [0.116, 0.157, 0.068]} color={ink} polish={0.24} />
          <Clay at={[-0.035, 0.064, owl ? 0.675 : 0.578]} size={[0.034, 0.042, 0.012]} color={light} polish={0.27} />
          <Clay at={[0.033, -0.042, owl ? 0.676 : 0.579]} size={[0.014, 0.018, 0.009]} color={light} />
        </group>)}
      </group>
      {owl ? <Clay at={[0, 0.235, 0.615]} size={[0.117, 0.154, 0.126]} color={accent} turn={[0.30, 0, 0]} /> : <>
        <group ref={nose}><Clay at={[0, .196, puppy ? .663 : .596]} size={otter || puppy ? [.159, .091, .089] : [.114, .076, .071]} color={rabbit ? accent : ink} polish={.32} /></group>
        <Clay at={[0, -0.003, otter ? 0.626 : 0.573]} size={[0.121, 0.079, 0.036]} color={ink} turn={[0, 0, -0.085]} />
        <Clay at={[0.024, -0.042, otter ? 0.66 : 0.608]} size={[0.055, 0.027, 0.015]} color={cheek} />
      </>}
    </group>

    {!owl && (!peeking || isRestingBuddy(state) || state === 'dragging' || !!journey) && <group ref={arms}>{sides.map(side => <group key={side} position={[side * .43, -.51, .21]}>
      <Clay at={[side * .13, -.21, .06]} size={[.20, .30, .17]} color={coat} turn={[.30, 0, side * .34]} />
      <Clay at={[side * .22, -.34, .17]} size={[.15, .13, .14]} color={soft} />
    </group>)}</group>}
    {peeking && !isRestingBuddy(state) && state !== 'dragging' && !journey && <group position={[-1.15, -.63, .49]}>
      <Clay at={[.46, -.13, -.10]} size={[.51, .15, .17]} color={coat} turn={[0, 0, -.24]} />
      <Clay at={[0, 0, .04]} size={[.22, .14, .15]} color={owl ? coat : soft} turn={[0, 0, -.20]} />
      {[0, 1, 2].map(i => <Clay key={i} at={[-.13 + i * .094, -.04, .15]} size={[.04, .078, .055]} color={owl ? accent : soft} turn={[0, 0, .22]} />)}
    </group>}
    </group>
  </group>
}

function SceneViewport({ onReady, onLost }: { onReady: () => void; onLost: () => void }) {
  const { camera, gl, invalidate, size } = useThree()
  useLayoutEffect(() => {
    const orthographic = camera as OrthographicCamera
    orthographic.zoom = Math.min(size.height / 3.85, size.width / 3.65)
    orthographic.updateProjectionMatrix()
    invalidate()
  }, [camera, invalidate, size.height, size.width])

  useEffect(() => {
    const canvas = gl.domElement
    const frame = requestAnimationFrame(onReady)
    const lose = (event: Event) => { event.preventDefault(); onLost() }
    canvas.addEventListener('webglcontextlost', lose)
    return () => {
      cancelAnimationFrame(frame)
      canvas.removeEventListener('webglcontextlost', lose)
    }
  }, [gl, onLost, onReady])
  return null
}

export default function MascotScene({ onReady, onLost, ...pose }: PoseProps & {
  onReady: () => void; onLost: () => void
}) {
  return <Canvas orthographic camera={{ position: [0, 0, 8], near: 0.1, far: 20 }} dpr={[1, 1.5]} frameloop="demand" gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}>
    <hemisphereLight args={['#fff2df', '#a2a1c8', 1.72]} />
    <directionalLight position={[-3, 5, 5]} intensity={2.15} color="#fff1da" />
    <directionalLight position={[4, 2, -4]} intensity={1.65} color="#dce4ff" />
    <directionalLight position={[2, -1, 5]} intensity={0.38} color="#fff4e9" />
    <SceneViewport onReady={onReady} onLost={onLost} />
    <Animal key={pose.id} {...pose} />
  </Canvas>
}
