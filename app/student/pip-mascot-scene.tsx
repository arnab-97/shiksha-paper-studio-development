'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { Group, OrthographicCamera } from 'three'
import { buddies, type BuddyId } from './pip-buddies'

type Vec3 = [number, number, number]
const ink = '#30232f'
const glint = '#fff7e8'
const sides = [-1, 1] as const

function Clay({ at, size, color, turn = [0, 0, 0] }: { at: Vec3; size: Vec3; color: string; turn?: Vec3 }) {
  return <mesh position={at} rotation={turn} scale={size}>
    <sphereGeometry args={[1, 24, 16]} />
    <meshStandardMaterial color={color} roughness={0.82} />
  </mesh>
}

function Point({ at, size, color, angle = 0 }: { at: Vec3; size: Vec3; color: string; angle?: number }) {
  return <mesh position={at} rotation={[0, 0, angle]} scale={size}>
    <coneGeometry args={[1, 2, 24]} />
    <meshStandardMaterial color={color} roughness={0.82} />
  </mesh>
}

function Animal({ id, reducedMotion }: { id: BuddyId; reducedMotion: boolean }) {
  const { coat, soft, accent } = buddies[id]
  const head = useRef<Group>(null)
  const ears = useRef<Group>(null)
  const eyes = useRef<Group>(null)
  const started = useRef<number | null>(null)
  const invalidate = useThree(state => state.invalidate)

  useEffect(() => {
    started.current = null
    invalidate()
  }, [invalidate, reducedMotion])

  useFrame(({ clock }) => {
    if (!head.current || !ears.current || !eyes.current) return
    started.current ??= clock.elapsedTime
    const time = reducedMotion ? 1 : Math.min(1, (clock.elapsedTime - started.current) / 0.65)
    const bounce = Math.sin(time * Math.PI) * (1 - time)
    head.current.position.y = -((1 - time) ** 2) * 0.14 + bounce * 0.12
    head.current.rotation.z = id === 'owl' ? bounce * 0.37 : 0
    head.current.rotation.x = id === 'otter' ? bounce * 0.45 : 0
    ears.current.rotation.z = id === 'fox' ? Math.sin(time * Math.PI * 3) * (1 - time) * 0.14 : 0
    ears.current.position.y = id === 'rabbit' ? bounce * 0.24 : 0
    eyes.current.scale.y = id === 'owl' ? 1 - 0.92 * Math.max(0, 1 - Math.abs(time - 0.43) * 10) : 1
    if (time < 1) invalidate()
  })

  return <>
    {id === 'fox' && <group position={[1.02, -0.45, -0.45]} rotation={[0, 0, -0.9]}>
      <Clay at={[0, 0, 0]} size={[0.27, 0.69, 0.24]} color={coat} />
      <Clay at={[0.004, 0.44, 0.02]} size={[0.21, 0.29, 0.21]} color={soft} />
    </group>}
    {id === 'otter' && <Clay at={[1.24, -0.59, -0.4]} size={[0.62, 0.15, 0.19]} color={coat} turn={[0, 0, 0.26]} />}
    <Clay at={[0, -0.49, -0.23]} size={[0.83, 0.38, 0.36]} color={coat} />
    <Clay at={[0, -0.58, 0.05]} size={[0.53, 0.26, 0.18]} color={soft} />
    <group ref={head}>
      <group ref={ears}>
        {sides.map(side => <group key={side}>
          {id === 'fox' && <>
            <Point at={[side * 0.56, 0.85, -0.05]} size={[0.34, 0.47, 0.24]} color={coat} angle={-side * 0.24} />
            <Point at={[side * 0.59, 0.87, 0.11]} size={[0.21, 0.26, 0.14]} color={soft} angle={-side * 0.24} />
          </>}
          {id === 'rabbit' && <>
            <Clay at={[side * 0.38, 0.88, -0.09]} size={[0.21, 0.58, 0.21]} color={coat} turn={[0, 0, -side * 0.19]} />
            <Clay at={[side * 0.41, 0.96, 0.06]} size={[0.113, 0.40, 0.095]} color={soft} turn={[0, 0, -side * 0.19]} />
          </>}
          {id === 'owl' && <Clay at={[side * 0.59, 0.86, -0.04]} size={[0.18, 0.29, 0.20]} color={coat} turn={[0, 0, -side * 0.49]} />}
          {id === 'otter' && <>
            <Clay at={[side * 0.76, 0.64, -0.03]} size={[0.235, 0.245, 0.21]} color={coat} />
            <Clay at={[side * 0.78, 0.67, 0.136]} size={[0.126, 0.14, 0.08]} color={accent} />
          </>}
        </group>)}
      </group>
      <Clay at={[0, 0.36, 0]} size={[id === 'otter' ? 0.96 : 0.89, id === 'owl' ? 0.65 : 0.59, 0.53]} color={coat} />
      {sides.map(side => <group key={side}>
        {id === 'fox' && <Clay at={[side * 0.40, 0.14, 0.35]} size={[0.48, 0.24, 0.20]} color={soft} turn={[0, 0, side * 0.32]} />}
        {id === 'owl' && <Clay at={[side * 0.34, 0.41, 0.41]} size={[0.37, 0.40, 0.16]} color={soft} />}
        {id === 'otter' && <Clay at={[side * 0.21, 0.11, 0.47]} size={[0.30, 0.21, 0.16]} color={soft} />}
        {id === 'rabbit' && <Clay at={[side * 0.55, 0.24, 0.42]} size={[0.14, 0.07, 0.045]} color={accent} />}
        {id === 'otter' && [0, 1, 2].map(index => <Clay key={index} at={[side * 0.53, 0.21 - index * 0.075, 0.49]} size={[0.22, 0.011, 0.02]} color={ink} turn={[0, 0, side * (0.18 - index * 0.18)]} />)}
      </group>)}
      <group ref={eyes} position={[0, 0.45, 0]}>
        {sides.map(side => <group key={side} position={[side * 0.34, 0, 0]}>
          {id === 'owl' && <Clay at={[0, 0, 0.55]} size={[0.22, 0.25, 0.07]} color={accent} />}
          <Clay at={[0, 0, id === 'owl' ? 0.61 : 0.49]} size={id === 'owl' ? [0.132, 0.17, 0.063] : [0.101, 0.136, 0.067]} color={ink} />
          <Clay at={[-0.025, 0.045, id === 'owl' ? 0.672 : 0.551]} size={[0.033, 0.036, 0.015]} color={glint} />
        </group>)}
      </group>
      {id === 'owl'
        ? <Point at={[0, 0.22, 0.61]} size={[0.125, 0.15, 0.105]} color={accent} angle={Math.PI} />
        : <>
          <Clay at={[0, 0.19, 0.58]} size={id === 'otter' ? [0.15, 0.091, 0.078] : [0.111, 0.068, 0.068]} color={id === 'rabbit' ? accent : ink} />
          <Clay at={[0, 0.034, 0.535]} size={[0.104, 0.026, 0.028]} color={ink} />
        </>}
    </group>
    {sides.map(side => <group key={side}>
      <Clay at={[side * 0.95, -0.69, 0.11]} size={[0.45, 0.155, 0.19]} color={coat} turn={[0, 0, -side * (id === 'owl' ? 0.54 : 0.24)]} />
      <Clay at={[side * 1.25, -0.9, 0.57]} size={[0.22, id === 'owl' ? 0.20 : 0.16, 0.13]} color={id === 'owl' ? coat : soft} turn={[0, 0, -side * 0.25]} />
      {id !== 'owl' && [0, 1].map(index => <Clay key={index} at={[side * 1.25 + (index - 0.5) * 0.084, -0.95, 0.684]} size={[0.011, 0.042, 0.011]} color={accent} />)}
    </group>)}
  </>
}

function SceneViewport({ onReady, onLost }: { onReady: () => void; onLost: () => void }) {
  const { camera, gl, invalidate, size } = useThree()
  useLayoutEffect(() => {
    const orthographic = camera as OrthographicCamera
    orthographic.zoom = Math.min(size.height / 3, size.width / 3.22)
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

export default function MascotScene({ id, reducedMotion, onReady, onLost }: {
  id: BuddyId
  reducedMotion: boolean
  onReady: () => void
  onLost: () => void
}) {
  return <Canvas orthographic camera={{ position: [0, 0, 8], near: 0.1, far: 20 }} dpr={[1, 1.5]} frameloop="demand" gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}>
    <ambientLight intensity={0.78} />
    <directionalLight position={[-3, 5, 6]} intensity={2.05} color="#fff3de" />
    <directionalLight position={[4, 1, -3]} intensity={1.05} color="#dce4ff" />
    <SceneViewport onReady={onReady} onLost={onLost} />
    <Animal key={id} id={id} reducedMotion={reducedMotion} />
  </Canvas>
}
