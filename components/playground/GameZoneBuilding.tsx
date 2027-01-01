'use client'

import { useFrame } from '@react-three/fiber'
import { SceneLabel } from './SceneLabel'
import { useRef } from 'react'
import type { MeshStandardMaterial } from 'three'
import { Block } from './PetCompanion'

export function GameZoneBuilding() {
  const neon = useRef<MeshStandardMaterial>(null)
  useFrame(({ clock }) => { if (neon.current) neon.current.emissiveIntensity = 1.2 + Math.sin(clock.elapsedTime * 2) * .28 })
  return <group position={[14, 0, -12.5]}>
    <Block position={[0, .17, 0]} size={[10.8, .34, 10]} color="#7b8575" shadow />
    <Block position={[0, 1.95, -.28]} size={[9.55, 3.66, 8.88]} color="#2c5858" shadow />
    <Block position={[0, 3.98, -.10]} size={[10.12, .46, 9.44]} color="#29474b" shadow />
    <Block position={[0, 4.35, -.08]} size={[8.45, .32, 7.84]} color="#47696c" />
    <Block position={[0, 2.89, 4.28]} size={[9.56, .14, .19]} color="#8fdcc1" />
    <Block position={[0, 3.39, 4.42]} size={[5.55, 1.04, .28]} color="#293c52" />
    <SceneLabel position={[0, 3.47, 4.59]} text="GAME ZONE" kind="arcade" />
    {[-3.15, 3.15].map(x => <group key={x} position={[x, 0, 4.22]}><Block position={[0, 1.75, 0]} size={[2.17, 1.9, .14]} color="#637da0" /><Block position={[0, 1.75, .09]} size={[.065, 1.9, .065]} color="#acb7ca" /><Block position={[0, 1.05, .1]} size={[2.18, .07, .07]} color="#acb7ca" /></group>)}
    <Block position={[0, 1.42, 4.25]} size={[2.65, 2.53, .20]} color="#26394a" />
    <mesh position={[0, 1.58, 4.41]}><ringGeometry args={[1.27, 1.39, 16, 1, 0, Math.PI]} /><meshStandardMaterial ref={neon} color="#b2f5d5" emissive="#64d5a7" /></mesh>
    {[-1.34, 1.34].map(x => <Block key={x} position={[x, .89, 4.41]} size={[.12, 1.49, .14]} color="#b2f5d5" />)}
    <Block position={[0, .07, 5.58]} size={[2.75, .14, 2.45]} color="#9c95b8" />
  </group>
}
