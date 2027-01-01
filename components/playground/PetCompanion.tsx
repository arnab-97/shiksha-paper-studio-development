'use client'

import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { Group, Vector3 } from 'three'
import { worldFrame } from '@/lib/playground/store'
import type { PetId, Point } from '@/lib/playground/types'

export function Orb({ position = [0, 0, 0], scale, color }: { position?: Point; scale: Point; color: string }) {
  return <mesh position={position} scale={scale}><sphereGeometry args={[.5, 10, 7]} /><meshStandardMaterial color={color} roughness={.86} flatShading /></mesh>
}
export function Block({ position, size, color, shadow = false }: { position: Point; size: Point; color: string; shadow?: boolean }) {
  return <mesh position={position} castShadow={shadow} receiveShadow={shadow}><boxGeometry args={size} /><meshStandardMaterial color={color} roughness={.86} /></mesh>
}
const color: Record<PetId, string> = { owl: '#a69bd6', parrot: '#68b99c', bluebird: '#78a9ed', dog: '#c99058', fox: '#e77a40', rabbit: '#c3d7bd', otter: '#a46f58', cat: '#6f6887' }
const flying = new Set<PetId>(['owl', 'parrot', 'bluebird'])
export function PetCompanion({ pet, id, local }: { pet: PetId; id: string; local: boolean }) {
  const model = useRef<Group>(null), left = useRef<Group>(null), right = useRef<Group>(null), tail = useRef<Group>(null)
  const feet = useRef<(Group | null)[]>([])
  const target = useRef(new Vector3())
  const fly = flying.has(pet)
  useFrame(({ clock }, dt) => {
    const player = local ? worldFrame.local : worldFrame.remotes.get(id)
    if (!model.current || !player) return
    const t = clock.elapsedTime, yaw = player.rotationY
    const moving = player.animState === 'walk' || player.animState === 'run'
    const swing = t * (player.animState === 'run' ? 19 : 13)
    const back = player.animState === 'sit' ? .45 : fly ? .75 : 1.35
    target.current.set(player.position[0] + Math.cos(yaw) * 1.05 - Math.sin(yaw) * back, fly ? (player.animState === 'sit' ? 1.25 : 1.86) + Math.sin(t * 3) * .16 + player.position[1] : (moving ? Math.abs(Math.sin(swing)) * (pet === 'rabbit' ? .24 : .11) : Math.max(0, Math.sin(t * 1.8) - .92) * .85), player.position[2] - Math.sin(yaw) * 1.05 - Math.cos(yaw) * back)
    if (model.current.position.y < -5) model.current.position.copy(target.current)
    else model.current.position.lerp(target.current, 1 - Math.exp(-8 * dt))
    const angle = yaw - model.current.rotation.y
    model.current.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-8 * dt))
    model.current.rotation.z = fly ? Math.sin(t * 3) * .1 : 0
    if (left.current && right.current) { left.current.rotation.z = Math.sin(t * 11) * .65; right.current.rotation.z = -left.current.rotation.z }
    if (tail.current) tail.current.rotation.y = Math.sin(t * (moving ? 10 : 4)) * .52
    feet.current.forEach((foot, i) => { if (foot) foot.rotation.x = moving ? Math.sin(swing + (i % 2 ? Math.PI : 0)) * .55 : 0 })
  })
  const coat = color[pet]
  return <group ref={model} position={[0, -10, 0]}>
    {fly ? <>
      <Orb position={[0, .18, 0]} scale={[.42, .52, .41]} color={coat} />
      <Orb position={[0, .45, .04]} scale={[.46, .39, .39]} color={coat} />
      <Orb position={[0, .19, .16]} scale={[.32, .34, .16]} color="#f1dfbf" />
      {[-1, 1].map(side => <group key={side} position={[side * .11, .45, .202]}><Orb scale={[.15, .16, .07]} color="#f1dfbf" /><Orb position={[0, 0, .036]} scale={[.062, .075, .039]} color="#293743" /></group>)}
      <Orb position={[0, .392, .249]} scale={[.10, .085, .11]} color="#f2ad57" />
      <group ref={left} position={[-.15, .23, 0]}><Orb position={[-.20, 0, -.07]} scale={[.49, .12, .25]} color={coat} /></group>
      <group ref={right} position={[.15, .23, 0]}><Orb position={[.20, 0, -.07]} scale={[.49, .12, .25]} color={coat} /></group>
    </> : <>
      <Orb position={[0, .31, 0]} scale={[.40, .42, .65]} color={coat} />
      <Orb position={[0, .45, .28]} scale={[.39, .37, .37]} color={coat} />
      <Orb position={[0, .40, .43]} scale={[.24, .18, .21]} color="#f0dcc0" /><Orb position={[0, .43, .51]} scale={[.085, .055, .052]} color="#34313d" />
      {[-1, 1].map(side => <group key={side}><Orb position={[side * .113, .49, .426]} scale={[.045, .06, .035]} color="#34313d" /><Orb position={[side * .15, pet === 'dog' ? .49 : .64, .22]} scale={[.135, pet === 'rabbit' ? .37 : .23, .13]} color={coat} /></group>)}
      {[-1, 1].flatMap((x, i) => [-1, 1].map((z, j) => <group key={`${x}:${z}`} ref={node => { feet.current[i * 2 + j] = node }} position={[x * .126, .21, z * .19]}><Orb position={[0, -.105, .025]} scale={[.12, .22, .15]} color={coat} /></group>))}
      <group ref={tail} position={[0, .36, -.24]} rotation-x={-.4}><Orb position={[0, .05, -.19]} scale={[pet === 'fox' ? .25 : .13, .16, .43]} color={coat} /></group>
    </>}
  </group>
}
