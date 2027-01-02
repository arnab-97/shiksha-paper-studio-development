'use client'
import { useMemo, useEffect } from 'react'
import { CampusKit, wood, cream, steel, gold } from './campusKit'
import { SceneLabel } from './SceneLabel'
import { chairPose, slots } from '@/lib/playground/collision'
import type { CampusGroup } from '@/lib/playground/types'
import type { LightingMode } from './PlaygroundClient'

function furniture(slot: number, seats: number) {
  const k = new CampusKit(),
    [cx, , cz] = slots[slot]
  k.at(cx, cz, 0, () => {
    k.ao(0, 0, 3.6, 3.6)
    k.add('disk', [0, 0.91, 0], [2.31, 0.12, 2.31], wood, 'oak')
    k.add('taper', [0, 0.99, 0], [2.3, 0.05, 2.3], gold, 'oak')
    k.add('disk', [0, 1.002, 0], [2.24, 0.045, 2.24], '#f8c887', 'oak')
    for (let i = -3; i <= 3; i++) {
      const z = i * 0.308
      k.box(0, 1.025, z, 2 * Math.sqrt(1.25 - z * z), 0.003, 0.011, '#754029', 'plain')
    }
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        k.box(0.53 * x, 0.45, z * 0.53, 0.14, 0.89, 0.14, wood)
        k.ao(0.53 * x, z * 0.53, 0.54, 0.54)
      }
      k.box(0.53 * x, 0.3, 0, 0.11, 0.1, 1.1, wood)
      k.at(0.55 * x, 0.32 * x, x * 0.4, () => {
        k.box(0, 1.046, 0, 0.52, 0.036, 0.36, x === 1 ? '#5599a5' : '#da7239', 'plain')
        for (const s of [-1, 1]) k.box(0.125 * s, 1.074, 0, 0.233, 0.03, 0.34, cream, 'plain')
        for (let j = -3; j <= 3; j++) k.add('hoop', [0, 1.09, j * 0.043], [0.066, 0.066, 0.066], steel, 'iron')
      })
    }
    k.post(0, 1.075, 0, 0.34, 0.085, steel)
    k.post(0, 1.265, 0, 0.25, 0.3, cream, 'glow')
    k.add('cone', [0, 1.47, 0], [0.46, 0.16, 0.46], steel, 'iron')
    k.light(0, 1.27, 0, 1.35)
    k.post(-0.24, 1.24, 0.69, 0.18, 0.43, '#59a69a')
    k.post(-0.24, 1.48, 0.69, 0.14, 0.06, steel)
    k.post(0.22, 1.15, -0.69, 0.21, 0.24, gold)
    for (let i = 0; i < 5; i++)
      k.line(
        [0.22, 1.12, -0.69],
        [0.11 + i * 0.05, 1.43 + (i % 2) * 0.06, -0.69],
        0.035,
        ['#ff6969', gold, '#60b4be'][i % 3],
        'plain'
      )
  })
  for (let i = 0; i < seats; i++) {
    const p = chairPose({ slot, seats }, i)
    k.at(p.position[0], p.position[2], p.rotationY, () => {
      k.box(0, 0.402, 0, 0.79, 0.11, 0.78, wood)
      k.add('bevel', [0, 0.49, 0.02], [0.75, 0.096, 0.68], '#7da999', 'plain')
      for (const x of [-1, 1])
        for (const z of [-1, 1]) {
          k.box(x * 0.32, 0.204, z * 0.3, 0.075, 0.4, 0.075, wood)
          k.ao(x * 0.32, z * 0.3, 0.34, 0.34)
        }
      for (let j = -2; j <= 2; j++) k.box(j * 0.158, 0.784, -0.46, 0.093, 0.77, 0.072, '#cd925e')
      k.box(0, 1.15, -0.46, 0.86, 0.128, 0.102, wood)
    })
  }
  return k.build()
}
export function GroupTable({ group, lighting }: { group: CampusGroup; lighting: LightingMode }) {
  const kit = useMemo(() => furniture(group.slot, group.seats), [group.slot, group.seats])
  useEffect(() => () => kit.dispose(), [kit])
  const hour = (new Date().getUTCHours() + 5.5) % 24
  kit.halo.opacity = lighting === 'Morning' || (lighting === 'Auto IST' && hour >= 6 && hour < 17) ? 0.24 : 0.92
  kit.mats.glow.emissiveIntensity = kit.halo.opacity * 2
  return (
    <>
      <primitive object={kit.root} />
      <group position={slots[group.slot]}>
        <SceneLabel
          position={[0, 2.65, 0]}
          text={group.name}
          detail={`• ${group.members.length}/${group.seats}`}
          kind="table"
        />
      </group>
    </>
  )
}
