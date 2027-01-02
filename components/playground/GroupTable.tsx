'use client'

import { finish } from './campusMaterials'
import { SceneLabel } from './SceneLabel'
import { chairPose, slots } from '@/lib/playground/collision'
import type { CampusGroup } from '@/lib/playground/types'
import { Block, Orb } from './PetCompanion'

export function GroupTable({ group }: { group: CampusGroup }) {
  return <><group position={slots[group.slot]}>
    <mesh position={[0, .95, 0]} material={finish('oak')} castShadow receiveShadow><cylinderGeometry args={[1.08, 1.08, .14, 32]} /></mesh>
    <Block position={[0, .44, 0]} size={[.33, .9, .33]} color="#694e47" />
    <Orb position={[0, 1.04, 0]} scale={[.34, .11, .34]} color="#6d6c56" />
    <mesh position-y={1.19}><cylinderGeometry args={[.115, .137, .26, 8]} /><meshStandardMaterial color="#efd99f" emissive="#dba35e" emissiveIntensity={.45} /></mesh>
    <Orb position={[0, 1.34, 0]} scale={[.31, .10, .31]} color="#6d6c56" />
    {[-1, 1].map(side => <group key={side} position={[side * .56, 1.027, side * .28]} rotation-y={side * .23}><Block position={[0, 0, 0]} size={[.40, .048, .31]} color={side === 1 ? '#738baf' : '#8a9b6f'} />{[-1,1].map(page => <group key={page} rotation-z={page*.085}><Block position={[page*.094, .024, .006]} size={[.18, .03, .284]} color="#fff4de" /></group>)}<Block position={[.01, .046, .12]} size={[.27, .018, .024]} color="#f5af3a" /></group>)}
    <SceneLabel position={[0, 2.45, 0]} text={group.name} detail={`• ${group.members.length}/${group.seats}`} kind="table" />
  </group>{Array.from({ length: group.seats }, (_, seat) => {
    const pose = chairPose(group, seat)
    return <group key={seat} position={[pose.position[0], 0, pose.position[2]]} rotation-y={pose.rotationY}>
      <Block position={[0, .40, 0]} size={[.61, .13, .59]} color="#c79662" /><Block position={[0, .68, -.24]} size={[.62, .43, .11]} color="#8ebaa1" />
      {[-1, 1].flatMap(x => [-1, 1].map(z => <Block key={`${x}${z}`} position={[x * .23, .18, z * .22]} size={[.07, .35, .07]} color="#695045" />))}
    </group>
  })}</>
}
