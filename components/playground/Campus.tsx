'use client'

import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group } from 'three'
import { benches, trees } from '@/lib/playground/collision'
import { Block, Orb } from './PetCompanion'
import { GameZoneBuilding } from './GameZoneBuilding'

const greens = ['#508f65', '#65a46e', '#7bb582', '#467e6c']
const paving = ['#d7c7a4', '#cabc9c', '#e0d0ad', '#d5bc9a']
const flowerBeds = [[-6, 8], [6, 8], [-5, -9], [5, -9], [-5, 16], [5, 16], [20, -6], [-17, -3]]
function Fountain() {
  const jets = useRef<Group>(null)
  useFrame(({ clock }) => { jets.current?.children.forEach((child, i) => { const t = (clock.elapsedTime * .65 + i / 20) % 1; const a = i * 2.39996; child.position.set(Math.cos(a) * t * 1.45, 1.71 + Math.sin(t * Math.PI) * 1.3 - t * 1.15, Math.sin(a) * t * 1.45) }) })
  return <group>
    <mesh receiveShadow position-y={.25}><cylinderGeometry args={[2.62, 2.81, .48, 16]} /><meshStandardMaterial color="#b0b2a0" flatShading /></mesh>
    <mesh position-y={.50}><cylinderGeometry args={[2.42, 2.42, .08, 32]} /><meshStandardMaterial color="#56b6be" metalness={.17} roughness={.28} /></mesh>
    <mesh rotation-x={Math.PI / 2} position-y={.56}><torusGeometry args={[2.52, .13, 6, 32]} /><meshStandardMaterial color="#e5d4b2" /></mesh>
    <mesh position-y={.99}><cylinderGeometry args={[.32, .53, 1.01, 8]} /><meshStandardMaterial color="#e5d4b2" flatShading /></mesh>
    <mesh position-y={1.52}><cylinderGeometry args={[.93, .53, .18, 12]} /><meshStandardMaterial color="#d1c4a6" /></mesh>
    <mesh position-y={1.63}><cylinderGeometry args={[.77, .77, .06, 20]} /><meshStandardMaterial color="#80ccd0" /></mesh>
    <Orb position={[0, 1.76, 0]} scale={[.34, .31, .34]} color="#dfd2b1" />
    <group ref={jets}>{Array.from({ length: 20 }, (_, i) => <Orb key={i} scale={[.075, .15, .075]} color="#a9e9e5" />)}</group>
  </group>
}

export function Campus() {
  return <>
    <Block position={[0, -.46, 0]} size={[120, .8, 120]} color="#789e72" shadow />
    <mesh position={[0, -.037, 0]} receiveShadow><cylinderGeometry args={[8.25, 8.25, .12, 48]} /><meshStandardMaterial color="#d7c7a4" /></mesh>
    <Block position={[0, -.003, 16]} size={[6.1, .09, 21]} color="#d2bf9e" shadow />
    <Block position={[0, -.003, -16]} size={[5.25, .09, 21]} color="#d2bf9e" shadow />
    <Block position={[0, -.002, 0]} size={[54, .09, 4.5]} color="#d2bf9e" shadow />
    <Block position={[14, -.001, -4.6]} size={[3.4, .09, 8.3]} color="#d2bf9e" shadow />
    {Array.from({ length: 82 }, (_, i) => {
      const row = Math.floor(i / 5), col = i % 5
      const z = 8 + row * 1.04, x = (col - 2) * 1.18 + (row % 2 ? .13 : 0)
      return <Block key={i} position={[x, .045, z]} size={[1.11, .035, .96]} color={paving[(i * 13 + row) % paving.length]} />
    })}
    <mesh position-y={.034} rotation-x={-Math.PI / 2}><ringGeometry args={[7.68, 7.83, 48]} /><meshStandardMaterial color="#b2a787" /></mesh>
    <Fountain />
    {trees.map(([x, z], i) => <group key={i} position={[x, 0, z]} scale={.78 + (i % 5) * .12}>
      <mesh position-y={1.22} castShadow><cylinderGeometry args={[.22, .35, 2.7, 6]} /><meshStandardMaterial color="#78634b" flatShading /></mesh>
      <mesh position-y={3.56} castShadow><icosahedronGeometry args={[1.67, 1]} /><meshStandardMaterial color={greens[i % 4]} flatShading /></mesh>
      <mesh position={[.95, 2.94, .22]} castShadow><icosahedronGeometry args={[1.04, 0]} /><meshStandardMaterial color={greens[(i + 1) % 4]} flatShading /></mesh>
      <mesh position={[-.78, 3.04, .35]} castShadow><icosahedronGeometry args={[1.06, 0]} /><meshStandardMaterial color={greens[(i + 2) % 4]} flatShading /></mesh>
    </group>)}
    {benches.map(([x, z], i) => <group key={i} position={[x, 0, z]} rotation-y={z < 0 ? Math.PI : 0}>
      <Block position={[0, .53, 0]} size={[2, .14, .53]} color="#a87550" shadow /><Block position={[0, .88, .22]} size={[2, .2, .12]} color="#ae8056" />
      {[-.71, .71].map(b => <Block key={b} position={[b, .29, 0]} size={[.13, .55, .42]} color="#496050" />)}
    </group>)}
    {[-1, 1].flatMap(side => [9.4, 17.4, -7].map(z => <group key={`${side}:${z}`} position={[side * 3.7, 0, z]}>
      <mesh position-y={1.28}><cylinderGeometry args={[.065, .12, 2.55, 8]} /><meshStandardMaterial color="#435c50" /></mesh>
      <mesh position-y={2.7}><sphereGeometry args={[.23, 10, 8]} /><meshStandardMaterial color="#ffe2a4" emissive="#f4bc79" emissiveIntensity={.42} /></mesh>
      <Block position={[0, 2.95, 0]} size={[.38, .075, .38]} color="#435c50" />
    </group>))}
    {flowerBeds.map(([x, z], i) => <group key={i} position={[x, 0, z]}>
      <Orb position={[0, .15, 0]} scale={[2.4, .37, .97]} color="#53875f" />
      {Array.from({ length: 8 }, (_, j) => <Orb key={j} position={[(j % 4 - 1.5) * .44, .32 + (j % 3) * .04, j < 4 ? -.18 : .2]} scale={[.23, .23, .23]} color={['#edaf86', '#f2d897', '#ba9fcb'][Math.floor(i + j) % 3]} />)}
    </group>)}
    {Array.from({ length: 18 }, (_, i) => <mesh key={i} position={[(i - 9) * 6, 1.15, -33 - i % 3 * 4]} scale={[5 + i % 3, 5 + i % 4, 5]}><icosahedronGeometry args={[1, 1]} /><meshStandardMaterial color={greens[i % 4]} flatShading /></mesh>)}
    <GameZoneBuilding />
  </>
}
