'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef, type MutableRefObject } from 'react'
import { MathUtils, type Group, type OrthographicCamera } from 'three'

type Vec3 = [number, number, number]
const paper = '#f8f0db'
const ink = '#243c68'
const cover = '#506d9e'
const gold = '#f1bc5a'
const rule = '#9caac1'

function Block({ size, at, color, shadow = false }: { size: Vec3; at: Vec3; color: string; shadow?: boolean }) {
  return <mesh position={at} castShadow={shadow} receiveShadow={shadow}><boxGeometry args={size} /><meshStandardMaterial color={color} roughness={0.85} /></mesh>
}

function Notebook() {
  return (
    <group position={[-0.22, 0, 0.02]} rotation={[0, -0.16, 0]}>
      <Block size={[3.06, 0.08, 1.98]} at={[0, 0.02, 0]} color={ink} shadow />
      {[[-0.75, -1], [0.75, 1]].map(([x, side]) => (
        <group key={side} position={[x, 0.14, 0]} rotation={[0, 0, side * 0.055]}>
          <Block size={[1.42, 0.13, 1.88]} at={[0, 0, 0]} color={paper} shadow />
          {Array.from({ length: 3 }, (_, index) => <Block key={index} size={[1.42, 0.006, 0.006]} at={[0, 0.025 - index * 0.031, 0.941]} color={rule} />)}
          {Array.from({ length: 11 }, (_, index) => (
            <Block key={index} size={[1.21, 0.003, 0.009]} at={[0, 0.067, -0.58 + index * 0.128]} color={rule} />
          ))}
          <Block size={[0.011, 0.003, 1.58]} at={[-0.47, 0.07, 0.01]} color={gold} />
          <Block size={[0.6, 0.004, 0.03]} at={[0, 0.072, -0.73]} color={ink} />
          {side === 1 && [0.77, 0.52, 0.65].map((width, index) => <Block key={width} size={[width, 0.003, 0.021]} at={[-0.33 + width / 2, 0.072, -0.36 + index * 0.128]} color={ink} />)}
          {side === -1 && <group position={[0.06, 0.073, 0.17]}>
            <Block size={[0.66, 0.004, 0.018]} at={[0, 0, 0.32]} color={ink} />
            {[0.21, 0.35, 0.52, 0.43].map((height, index) => <Block key={height} size={[0.09, 0.004, height]} at={[-0.24 + index * 0.155, 0, 0.31 - height / 2]} color={index === 2 ? gold : cover} />)}
          </group>}
        </group>
      ))}
      {Array.from({ length: 10 }, (_, index) => (
        <mesh key={index} position={[0, 0.19, -0.8 + index * 0.177]}>
          <torusGeometry args={[0.111, 0.016, 8, 24]} />
          <meshStandardMaterial color={ink} metalness={0.3} roughness={0.37} />
        </mesh>
      ))}
    </group>
  )
}

function Pencil() {
  return <group position={[1.74, -0.28, 0.28]} rotation={[0, -0.15, -0.11]}>
    <group rotation={[Math.PI / 2, 0, 0]}>
      <mesh castShadow><cylinderGeometry args={[0.065, 0.065, 1.68, 6]} /><meshStandardMaterial color={gold} roughness={0.54} /></mesh>
      <mesh position={[0, 0.93, 0]} castShadow><cylinderGeometry args={[0.019, 0.065, 0.19, 6]} /><meshStandardMaterial color={paper} /></mesh>
      <mesh position={[0, 1.044, 0]}><coneGeometry args={[0.019, 0.05, 6]} /><meshStandardMaterial color={ink} /></mesh>
      <mesh position={[0, -0.88, 0]}><cylinderGeometry args={[0.065, 0.065, 0.08, 6]} /><meshStandardMaterial color={cover} metalness={0.25} /></mesh>
      <mesh position={[0, -0.961, 0]}><cylinderGeometry args={[0.062, 0.062, 0.083, 6]} /><meshStandardMaterial color={paper} /></mesh>
    </group>
  </group>
}

function StillLife({ target, onReady, onLost }: { target: MutableRefObject<{ x: number; y: number }>; onReady: () => void; onLost: () => void }) {
  const group = useRef<Group>(null)
  const start = useRef<number | null>(null)
  const { camera, gl, invalidate, size } = useThree()

  useLayoutEffect(() => {
    const projection = camera as OrthographicCamera
    projection.zoom = Math.min(size.width / 4.65, size.height / 3.2)
    projection.updateProjectionMatrix()
  }, [camera, size.width, size.height])

  useEffect(() => {
    const frame = requestAnimationFrame(onReady)
    const canvas = gl.domElement
    const onContextLost = (event: Event) => { event.preventDefault(); onLost() }
    canvas.addEventListener('webglcontextlost', onContextLost)
    return () => {
      cancelAnimationFrame(frame)
      canvas.removeEventListener('webglcontextlost', onContextLost)
    }
  }, [gl, onLost, onReady])

  useFrame(({ clock }, delta) => {
    const desk = group.current
    if (!desk) return
    start.current ??= clock.elapsedTime
    const progress = Math.min((clock.elapsedTime - start.current) / 0.85, 1)
    const entrance = (1 - progress) ** 3
    const tiltX = -target.current.y * 0.12
    const tiltY = target.current.x * 0.24
    desk.position.y = 0.26 * entrance
    desk.rotation.x = MathUtils.damp(desk.rotation.x, tiltX, 6, delta)
    desk.rotation.y = MathUtils.damp(desk.rotation.y, tiltY, 6, delta)
    if (progress < 1 || Math.abs(desk.rotation.x - tiltX) + Math.abs(desk.rotation.y - tiltY) > 0.002) invalidate()
  })

  return <>
    <hemisphereLight args={['#f7f5ed', '#7283a9', 1.85]} />
    <directionalLight position={[-3, 6, 4]} intensity={2.45} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-3.5} shadow-camera-right={3.5} shadow-camera-top={3.5} shadow-camera-bottom={-3.5} shadow-normalBias={0.035} />
    <mesh position={[0, -0.48, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[11, 11]} /><shadowMaterial opacity={0.31} />
    </mesh>
    <group ref={group}>
      <group position={[-0.23, -0.21, 0.05]} rotation={[0, 0.17, 0]}>
        <Block size={[2.98, 0.32, 2.03]} at={[0, 0, 0]} color={paper} shadow />
        <Block size={[3.08, 0.068, 2.15]} at={[0, -0.18, 0]} color={cover} shadow />
        <Block size={[3.08, 0.076, 2.15]} at={[0, 0.18, 0]} color={cover} shadow />
        <Block size={[0.085, 0.32, 2.13]} at={[-1.48, 0, 0]} color={cover} />
        {Array.from({ length: 5 }, (_, index) => <Block key={index} size={[2.95, 0.007, 0.009]} at={[0, -0.11 + index * 0.047, 1.019]} color={rule} />)}
      </group>
      <Notebook />
      <Pencil />
      <group position={[-1.55, -0.35, 1.52]} rotation={[0, -0.28, 0]}>
        <Block size={[0.48, 0.17, 0.31]} at={[0, 0, 0]} color={paper} shadow />
        <Block size={[0.29, 0.18, 0.318]} at={[-0.035, 0, 0]} color={cover} />
      </group>
    </group>
  </>
}

export function DeskCanvas({ onReady, onLost }: { onReady: () => void; onLost: () => void }) {
  const target = useRef({ x: 0, y: 0 })
  const wake = useRef<() => void>(null)
  return <Canvas
    orthographic
    camera={{ position: [3.4, 5.2, 6.8], near: 0.1, far: 40 }}
    dpr={[1, 1.5]}
    frameloop="demand"
    shadows="percentage"
    gl={{ alpha: true, antialias: true }}
    onCreated={({ invalidate }) => { wake.current = invalidate }}
    onPointerMove={event => {
      if (event.pointerType === 'touch') return
      const rect = event.currentTarget.getBoundingClientRect()
      target.current = { x: 2 * (event.clientX - rect.left) / rect.width - 1, y: 2 * (event.clientY - rect.top) / rect.height - 1 }
      wake.current?.()
    }}
    onPointerLeave={() => { target.current = { x: 0, y: 0 }; wake.current?.() }}
  ><StillLife target={target} onReady={onReady} onLost={onLost} /></Canvas>
}
