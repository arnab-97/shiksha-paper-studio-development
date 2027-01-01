'use client'

import { SceneLabel } from './SceneLabel'
import { chairPose, slots } from '@/lib/playground/collision'
import type { CampusGroup } from '@/lib/playground/types'
import { Block, Orb } from './PetCompanion'

export function GroupTable({ group }: { group: CampusGroup }) {
  return <><group position={slots[group.slot]}>
    <mesh position={[0, .95, 0]} castShadow><cylinderGeometry args={[1.08, 1.08, .14, 10]} /><meshStandardMaterial color="#c79662" roughness={.91} flatShading /></mesh>
    <Block position={[0, .44, 0]} size={[.33, .9, .33]} color="#694e47" />
    <Orb position={[0, 1.02, 0]} scale={[.33, .13, .33]} color="#f0d6a9" />
    <Orb position={[0, 1.13, 0]} scale={[.29, .25, .29]} color="#71a47f" />
    <SceneLabel position={[0, 2.45, 0]} text={group.name} detail={`${group.members.length}/${group.seats}`} kind="table" />
  </group>{Array.from({ length: group.seats }, (_, seat) => {
    const pose = chairPose(group, seat)
    return <group key={seat} position={[pose.position[0], 0, pose.position[2]]} rotation-y={pose.rotationY}>
      <Block position={[0, .40, 0]} size={[.61, .13, .59]} color="#c79662" /><Block position={[0, .68, -.24]} size={[.62, .43, .11]} color="#8ebaa1" />
      {[-1, 1].flatMap(x => [-1, 1].map(z => <Block key={`${x}${z}`} position={[x * .23, .18, z * .22]} size={[.07, .35, .07]} color="#695045" />))}
    </group>
  })}</>
}
