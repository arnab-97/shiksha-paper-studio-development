'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { Shape, SphereGeometry, type Group, type OrthographicCamera } from 'three'
import { buddies, type BuddyId } from './pip-buddies'
import { travelPose, unit, type BuddyJourney } from './pip-perches'

type PoseProps = { id: BuddyId; reducedMotion: boolean; peeking: boolean; journey: BuddyJourney | null }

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

function Animal({ id, reducedMotion, peeking, journey }: PoseProps) {
  const body = useRef<Group>(null)
  const feet = useRef<Group>(null)
  const arms = useRef<Group>(null)
  const wings = useRef<Group>(null)
  const tail = useRef<Group>(null)
  const head = useRef<Group>(null)
  const ears = useRef<Group>(null)
  const eyes = useRef<Group>(null)
  const started = useRef<number | null>(null)
  const invalidate = useThree(state => state.invalidate)
  const { coat, soft, accent } = buddies[id]
  const owl = id === 'owl'
  const rabbit = id === 'rabbit'
  const otter = id === 'otter'

  useEffect(() => { started.current = null; invalidate() }, [invalidate, reducedMotion, journey, peeking])
  useFrame(({ clock }) => {
    if (!body.current || !head.current || !ears.current || !eyes.current) return
    started.current ??= clock.elapsedTime
    const peek = reducedMotion || !peeking ? 1 : unit((clock.elapsedTime - started.current) / 1.02)
    const t = !reducedMotion && journey ? unit(journey.progress()) : 1
    const { gait, beat, tuck, brace, step } = travelPose(id, t)
    const direction = journey?.direction ?? 1
    const glance = peeking ? Math.sin(peek * Math.PI) : 0
    body.current.rotation.y = direction * gait * (owl ? .28 : .75)
    body.current.scale.set(1 + .12 * brace + (otter ? .17 * gait : 0), 1 - .23 * brace + (otter ? -.32 * gait : .08 * tuck), 1)
    body.current.position.y = -.25 * brace - (otter ? .28 * gait : 0)
    head.current.rotation.set(-.24 * brace + (owl ? -.16 * gait : .20 * gait), peeking ? -.33 - glance * .22 : direction * .23 * gait, peeking ? .23 + glance * .14 : direction * (owl ? -.12 : .16) * gait)
    ears.current.rotation.x = rabbit ? tuck * -.48 + beat * gait * .2 : -.12 * tuck
    ears.current.rotation.z = id === 'fox' ? direction * gait * beat * .12 : 0
    eyes.current.scale.y = 1 - .94 * unit(1 - Math.abs(peek - .71) * 15)
    wings.current?.children.forEach((wing, i) => {
      wing.rotation.z = sides[i] * (.10 + gait * (1.22 + beat * .78))
      wing.rotation.y = sides[i] * gait * (.25 + beat * .20)
    })
    feet.current?.children.forEach((foot, i) => {
      foot.position.y = -.93 - .12 * brace + tuck * (owl ? .40 : .19)
      foot.rotation.x = (rabbit ? -.40 : -.60) * tuck + (owl ? .7 * Math.max(0, step - .68) * gait : beat * gait * (sides[i] * .45))
    })
    arms.current?.children.forEach((arm, i) => { arm.rotation.z = direction * gait * (otter ? .83 : beat * .55 * sides[i]) })
    if (tail.current) {
      tail.current.rotation.y = direction * gait * (.32 + beat * .15)
      tail.current.rotation.z = (otter ? -1.1 : -.76) + gait * beat * .36
    }
    if (peek < 1 || (journey && !reducedMotion && t < 1)) invalidate()
  })

  return <group ref={body}>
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
    {id === 'fox' && <group ref={tail} position={[0.86, -0.59, -0.27]} rotation={[0, 0, -0.76]}>
      <Clay at={[0, 0, 0]} size={[0.33, 0.67, 0.28]} color={coat} />
      <Clay at={[0.02, 0.39, 0.055]} size={[0.24, 0.29, 0.23]} color={soft} />
    </group>}
    <Clay at={[0.13, -0.46, 0.06]} size={[0.365, 0.29, 0.36]} color={coat} />
    <Clay at={[0.13, -0.78, -0.1]} size={[0.68, 0.52, 0.44]} color={coat} />
    <Clay at={[0.14, -0.84, 0.253]} size={[0.46, 0.39, 0.17]} color={soft} />
    <Clay at={[0.16, -0.62, 0.28]} size={[0.56, 0.128, 0.18]} color={ribbon} turn={[0, 0, -0.07]} />
    <Clay at={[0.42, -0.76, 0.435]} size={[0.15, 0.214, 0.067]} color={ribbon} turn={[0, 0, 0.54]} />
    <Clay at={[0.365, -0.67, 0.48]} size={[0.073, 0.065, 0.031]} color={light} />

    <group position={[0.095, 0, 0]} ref={head}>
      <group ref={ears}>
        {sides.map(side => <group key={side}>
          {id === 'fox' && <FoxEar side={side} coat={coat} soft={soft} />}
          {rabbit && <>
            <Clay at={[side * 0.42, 1.01, -0.07]} size={[0.225, side > 0 ? 0.64 : 0.59, 0.20]} color={coat} turn={[0, 0, side * -0.24]} />
            <Clay at={[side * 0.45, 1.11, 0.083]} size={[0.137, 0.44, 0.075]} color={soft} turn={[0, 0, side * -0.24]} />
          </>}
          {owl && <Clay at={[side * 0.61, 0.88, -0.055]} size={[0.23, 0.32, 0.26]} color={coat} turn={[0, 0, side * -0.49]} />}
          {otter && <>
            <Clay at={[side * 0.79, 0.68, 0]} size={[0.245, 0.247, 0.2]} color={coat} />
            <Clay at={[side * 0.81, 0.70, 0.164]} size={[0.139, 0.15, 0.064]} color={accent} />
          </>}
        </group>)}
      </group>
      <Clay at={[0, 0.334, 0]} size={[otter ? 0.95 : 0.88, owl ? 0.74 : 0.67, 0.57]} color={coat} />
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
        <Clay at={[0, 0.196, 0.596]} size={otter ? [0.159, 0.091, 0.089] : [0.114, 0.076, 0.071]} color={rabbit ? accent : ink} polish={0.32} />
        <Clay at={[0, -0.003, otter ? 0.626 : 0.573]} size={[0.121, 0.079, 0.036]} color={ink} turn={[0, 0, -0.085]} />
        <Clay at={[0.024, -0.042, otter ? 0.66 : 0.608]} size={[0.055, 0.027, 0.015]} color={cheek} />
      </>}
    </group>

    {!owl && !peeking && <group ref={arms}>{sides.map(side => <group key={side} position={[side * .43, -.51, .21]}>
      <Clay at={[side * .13, -.21, .06]} size={[.20, .30, .17]} color={coat} turn={[.30, 0, side * .34]} />
      <Clay at={[side * .22, -.34, .17]} size={[.15, .13, .14]} color={soft} />
    </group>)}</group>}
    {peeking && <group position={[-1.15, -.63, .49]}>
      <Clay at={[.46, -.13, -.10]} size={[.51, .15, .17]} color={coat} turn={[0, 0, -.24]} />
      <Clay at={[0, 0, .04]} size={[.22, .14, .15]} color={owl ? coat : soft} turn={[0, 0, -.20]} />
      {[0, 1, 2].map(i => <Clay key={i} at={[-.13 + i * .094, -.04, .15]} size={[.04, .078, .055]} color={owl ? accent : soft} turn={[0, 0, .22]} />)}
    </group>}
  </group>
}

function SceneViewport({ onReady, onLost }: { onReady: () => void; onLost: () => void }) {
  const { camera, gl, invalidate, size } = useThree()
  useLayoutEffect(() => {
    const orthographic = camera as OrthographicCamera
    orthographic.zoom = Math.min(size.height / 3.32, size.width / 3.08)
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

export default function MascotScene({ id, reducedMotion, peeking, journey, onReady, onLost }: PoseProps & {
  onReady: () => void; onLost: () => void
}) {
  return <Canvas orthographic camera={{ position: [0, 0, 8], near: 0.1, far: 20 }} dpr={[1, 1.5]} frameloop="demand" gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}>
    <hemisphereLight args={['#fff2df', '#a2a1c8', 1.72]} />
    <directionalLight position={[-3, 5, 5]} intensity={2.15} color="#fff1da" />
    <directionalLight position={[4, 2, -4]} intensity={1.65} color="#dce4ff" />
    <directionalLight position={[2, -1, 5]} intensity={0.38} color="#fff4e9" />
    <SceneViewport onReady={onReady} onLost={onLost} />
    <Animal key={id} id={id} reducedMotion={reducedMotion} peeking={peeking} journey={journey} />
  </Canvas>
}
