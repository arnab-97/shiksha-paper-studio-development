'use client'

import { Component, type ReactNode, useRef, useSyncExternalStore } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Environment, Float, RoundedBox } from '@react-three/drei'
import { MathUtils, type Group } from 'three'

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

type Vec3 = [number, number, number]

type Book = {
  size: Vec3
  position: Vec3
  rotation: Vec3
  color: string
  floatSpeed: number
}

const BOOKS: Book[] = [
  { size: [1.7, 0.22, 1.25], position: [0, -0.42, 0], rotation: [0, 0.18, 0], color: '#f5f8f1', floatSpeed: 1.1 },
  { size: [1.5, 0.18, 1.14], position: [0.12, -0.14, 0.04], rotation: [0, -0.22, 0], color: '#2f8a72', floatSpeed: 1.4 },
  { size: [1.6, 0.2, 1.2], position: [-0.06, 0.1, -0.02], rotation: [0, 0.1, 0], color: '#d7f26a', floatSpeed: 1.25 },
]

function subscribeToReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function getPrefersReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches
}

function usePrefersReducedMotion() {
  return useSyncExternalStore(subscribeToReducedMotion, getPrefersReducedMotion, () => false)
}

function BookStack({ reducedMotion }: { reducedMotion: boolean }) {
  const stack = useRef<Group>(null)

  useFrame((state, delta) => {
    const group = stack.current
    if (!group || reducedMotion) return
    group.rotation.y = MathUtils.damp(group.rotation.y, state.pointer.x * 0.3, 4, delta)
    group.rotation.x = MathUtils.damp(group.rotation.x, -state.pointer.y * 0.16, 4, delta)
  })

  return (
    <group ref={stack} position={[0, 0.1, 0]}>
      {BOOKS.map(book => (
        <Float
          key={book.color}
          speed={reducedMotion ? 0 : book.floatSpeed}
          rotationIntensity={reducedMotion ? 0 : 0.12}
          floatIntensity={reducedMotion ? 0 : 0.5}
          floatingRange={[-0.04, 0.04]}
        >
          <RoundedBox args={book.size} radius={0.035} smoothness={4} position={book.position} rotation={book.rotation}>
            <meshStandardMaterial color={book.color} roughness={0.5} metalness={0} />
          </RoundedBox>
        </Float>
      ))}
    </group>
  )
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

export function StudentStoryCanvas() {
  const reducedMotion = usePrefersReducedMotion()

  return (
    <SceneBoundary>
      <Canvas
        camera={{ position: [0, 0.4, 4.6], fov: 32 }}
        dpr={[1, 1.75]}
        frameloop={reducedMotion ? 'demand' : 'always'}
        gl={{ alpha: true, antialias: true }}
      >
        <ambientLight intensity={0.6} />
        <directionalLight position={[3, 4, 5]} intensity={1.1} />
        <Environment preset="city" />
        <BookStack reducedMotion={reducedMotion} />
        <ContactShadows position={[0, -0.6, 0]} opacity={0.35} scale={5} blur={2.4} far={2} />
      </Canvas>
    </SceneBoundary>
  )
}
