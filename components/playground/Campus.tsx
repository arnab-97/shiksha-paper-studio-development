'use client'

import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group, Mesh, MeshBasicMaterial } from 'three'
import { benches, gazebo, trees } from '@/lib/playground/collision'
import { Block, Orb } from './PetCompanion'
import { GameZoneBuilding } from './GameZoneBuilding'
import { CampusGround } from './CampusGround'
import { CampusBackdrop } from './CampusBackdrop'

const greens = ['#608f4f', '#779e52', '#8bab5e', '#507d4a']
const flowerBeds = [[-6, 8], [6, 8], [-5, -9], [5, -9], [-5, 16], [5, 16], [20, -6], [-17, -3], [-3.05, -2.4], [3.05, -2.4], [-3.05, 2.4], [3.05, 2.4]]

function Fountain({ calm }: { calm: boolean }) {
  const jets = useRef<Group>(null), ripple = useRef<Mesh>(null)
  useFrame(({ clock }) => {
    const cycle = clock.elapsedTime * (calm ? .34 : .66)
    jets.current?.children.forEach((child, i) => {
      const t = (cycle + i / 21) % 1, a = i * 2.39996
      child.position.set(Math.cos(a) * t * 1.96, 1.66 + Math.sin(t * Math.PI) * 1.52 - t * 1.22, Math.sin(a) * t * 1.96)
    })
    if (ripple.current) {
      const t = cycle % 1
      ripple.current.scale.setScalar(1 + t * 2.6)
      ;(ripple.current.material as MeshBasicMaterial).opacity = (1 - t) * .63
    }
  })
  return <group>
    <mesh receiveShadow position-y={.23}><cylinderGeometry args={[2.72, 2.83, .43, 32]} /><meshStandardMaterial color="#a9a68e" /></mesh>
    <mesh position-y={.46}><cylinderGeometry args={[2.53, 2.53, .08, 48]} /><meshStandardMaterial color="#56a6ba" metalness={.22} roughness={.24} /></mesh>
    <mesh rotation-x={Math.PI / 2} position-y={.52}><torusGeometry args={[2.61, .14, 8, 48]} /><meshStandardMaterial color="#e1c9a0" /></mesh>
    <mesh ref={ripple} rotation-x={-Math.PI / 2} position-y={.512}><ringGeometry args={[.65, .69, 40]} /><meshBasicMaterial color="#c0f1f5" transparent opacity={.4} depthWrite={false} /></mesh>
    <mesh position-y={.92}><cylinderGeometry args={[.32, .59, .94, 16]} /><meshStandardMaterial color="#dfc6a2" /></mesh>
    <mesh position-y={1.40}><cylinderGeometry args={[1.0, .58, .22, 24]} /><meshStandardMaterial color="#c9b99e" /></mesh>
    <mesh position-y={1.52}><cylinderGeometry args={[.87, .87, .04, 32]} /><meshStandardMaterial color="#81cbd9" roughness={.24} /></mesh>
    <Orb position={[0, 1.72, 0]} scale={[.31, .44, .31]} color="#ebd1a9" />
    <group ref={jets}>{Array.from({ length: 21 }, (_, i) => <Orb key={i} scale={[.067, .155, .067]} color={i % 3 ? '#b2eaf0' : '#ecf4de'} />)}</group>
  </group>
}

function Gazebo() {
  return <group position={[gazebo[0], 0, gazebo[1]]}>
    <mesh position-y={.16} receiveShadow><cylinderGeometry args={[2.36, 2.54, .32, 8]} /><meshStandardMaterial color="#aba087" /></mesh>
    <mesh position-y={.37} receiveShadow><cylinderGeometry args={[2.25, 2.32, .20, 8]} /><meshStandardMaterial color="#b78657" /></mesh>
    {[0, 1, 2, 3, 4, 5, 6, 7].map(i => {
      const a = i * Math.PI / 4
      return <group key={i} rotation-y={a}>
        <Block position={[0, 1.61, 2.04]} size={[.20, 2.57, .20]} color="#a36c44" shadow />
        <Block position={[0, .53, 2.04]} size={[.30, .19, .30]} color="#785343" />
        <Block position={[0, 2.72, 2.04]} size={[.42, .19, .42]} color="#d3a373" />
        {i !== 0 && i !== 1 && <Block position={[.72, .99, 1.74]} size={[1.58, .11, .12]} color="#a6724d" />}
      </group>
    })}
    <mesh position-y={2.96} castShadow><cylinderGeometry args={[2.54, 2.64, .21, 8]} /><meshStandardMaterial color="#7d5343" /></mesh>
    <mesh position-y={3.53} castShadow><coneGeometry args={[2.63, 1.1, 8]} /><meshStandardMaterial color="#96694f" flatShading /></mesh>
    <mesh position-y={4.09}><coneGeometry args={[.66, .47, 8]} /><meshStandardMaterial color="#bd885b" /></mesh>
    <Block position={[0, .19, 2.32]} size={[1.47, .34, .64]} color="#b99065" />
    <Block position={[0, .092, 2.70]} size={[1.63, .18, .45]} color="#c29a73" />
    <mesh position-y={2.65}><cylinderGeometry args={[.15, .19, .37, 6]} /><meshStandardMaterial color="#ffd590" emissive="#eaad5e" emissiveIntensity={.65} /></mesh>
  </group>
}

function LampPool({ radius = 1.12, opacity = .19 }: { radius?: number; opacity?: number }) {
  return <>{[0, 1, 2].map(i => <mesh key={i} rotation-x={-Math.PI / 2} position-y={.081 + i * .002}><circleGeometry args={[radius * (1 - i * .24), 26]} /><meshBasicMaterial color="#f4cb7e" transparent opacity={opacity / 3} depthWrite={false} /></mesh>)}</>
}

export function Campus({ calm }: { calm: boolean }) {
  return <>
    <CampusBackdrop calm={calm} /><CampusGround /><Fountain calm={calm} /><Gazebo />
    {trees.map(([x, z], i) => <group key={i} position={[x, 0, z]} rotation-y={i * 2.39} scale={.91 + (i % 5) * .16}>
      <mesh position-y={1.26} castShadow><cylinderGeometry args={[.19, .34, 2.65, 8]} /><meshStandardMaterial color="#7a5d44" roughness={1} /></mesh>
      <mesh position={[.27, 2.12, 0]} rotation-z={-.48}><cylinderGeometry args={[.075, .15, 1.43, 7]} /><meshStandardMaterial color="#8d6b50" /></mesh>
      <Orb position={[0, 3.48, 0]} scale={[3.32, 2.67, 2.95]} color={greens[i % 4]} shadow />
      <Orb position={[.90, 3.01, .21]} scale={[2.25, 1.75, 2.2]} color={greens[(i + 1) % 4]} />
      <Orb position={[-.87, 3.05, .38]} scale={[2.20, 1.84, 2.08]} color={greens[(i + 3) % 4]} />
      <Orb position={[-.36, 4.14, .16]} scale={[2.12, 1.69, 2.19]} color={greens[2]} />
      <Orb position={[.83, 3.69, -.45]} scale={[1.62, 1.52, 1.92]} color={greens[1]} />
    </group>)}
    {benches.map(([x, z], i) => <group key={i} position={[x, 0, z]} rotation-y={z < 0 ? Math.PI : 0}>
      {[-.18, 0, .18].map(slat => <Block key={slat} position={[0, .51, slat]} size={[2.05, .075, .154]} color="#ad784e" shadow />)}
      {[.74, .91].map(y => <Block key={y} position={[0, y, .24]} size={[2.05, .136, .09]} color="#ba8654" />)}
      {[-.84, .84].map(b => <group key={b}><Block position={[b, .27, 0]} size={[.11, .53, .45]} color="#45594e" /><Block position={[b, .68, .045]} size={[.11, .07, .56]} color="#45594e" /><Block position={[b, .72, .24]} size={[.085, .43, .08]} color="#45594e" /></group>)}
    </group>)}
    {[-1, 1].flatMap(side => [9.4, 17.4, -10.8].map(z => <group key={`${side}:${z}`} position={[side * 3.8, 0, z]}>
      <LampPool />
      <mesh position-y={1.28}><cylinderGeometry args={[.066, .135, 2.55, 8]} /><meshStandardMaterial color="#43594e" /></mesh>
      <mesh position-y={2.67}><cylinderGeometry args={[.15, .24, .34, 6]} /><meshStandardMaterial color="#ffe0a3" emissive="#efb779" emissiveIntensity={.58} /></mesh>
      <mesh position-y={2.94}><coneGeometry args={[.29, .24, 6]} /><meshStandardMaterial color="#43594e" /></mesh>
    </group>))}
    {flowerBeds.map(([x, z], i) => <group key={i} position={[x, 0, z]} rotation-y={i * .64} scale={i < 8 ? 1 : .68}>
      <Orb position={[0, .115, 0]} scale={[2.14, .25, .77]} color="#65784d" />
      <Orb position={[-.30, .21, .02]} scale={[1.44, .30, .65]} color="#55844f" />
      {Array.from({ length: 7 }, (_, j) => <Orb key={j} position={[(j % 4 - 1.5) * .39, .31 + (j % 3) * .041, j < 4 ? -.12 : .19]} scale={[.181, .135, .182]} color={['#f2ad85', '#f1d080', '#b89ec1'][(i + j) % 3]} />)}
    </group>)}
    {[-23, -13, -4, 6, 22].map((x, i) => <Orb key={x} position={[x, .54, -26 + i % 2]} scale={[5.1, 1.45, 1.6]} color={greens[i % 4]} />)}
    <group position={[14, 0, -6.65]}><LampPool radius={1.58} opacity={.32} /></group>
    <GameZoneBuilding calm={calm} />
  </>
}
