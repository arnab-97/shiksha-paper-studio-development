'use client'

import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Matrix4, type InstancedMesh } from 'three'
import { surfaceHeight } from '@/lib/playground/collision'
import { seatsFor } from '@/lib/playground/seats'
import { worldFrame } from '@/lib/playground/store'
import { distance, type CampusGroup } from '@/lib/playground/types'

export function SeatHighlights({ groups }: { groups: CampusGroup[] }) {
  const mesh = useRef<InstancedMesh>(null!)
  const seats = useMemo(() => seatsFor(groups), [groups])
  const matrix = useMemo(() => new Matrix4(), [])
  useFrame(() => {
    const p = worldFrame.local
    const rings = mesh.current
    rings.count = 0
    if (!p || p.seatId) return
    for (const seat of seats) {
      if (seat.seatId.startsWith('arcade:') !== (p.zone === 'game_zone')) continue
      if (worldFrame.seats.has(seat.seatId) || distance(p.position, seat.position) > (seat.groupId ? 5 : 2.6)) continue
      if (seat.groupId && !groups.find((g) => g.id === seat.groupId)?.members.some((m) => m.id === p.userId)) continue
      const [x, , z] = seat.position
      rings.setMatrixAt(rings.count++, matrix.makeRotationX(-Math.PI / 2).setPosition(x, surfaceHeight(x, z) + 0.095, z))
    }
    if (rings.count) rings.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh key={seats.length} ref={mesh} args={[undefined, undefined, seats.length]} frustumCulled={false}>
      <ringGeometry args={[0.37, 0.425, 32]} />
      <meshBasicMaterial transparent opacity={0.8} color="#adffda" depthWrite={false} />
    </instancedMesh>
  )
}
