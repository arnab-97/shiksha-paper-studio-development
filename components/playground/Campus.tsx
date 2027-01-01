'use client'

import { useEffect, useMemo } from 'react'
import type { LightingMode } from './PlaygroundClient'
import { CampusKit } from './campusKit'
import { backdrop } from './CampusBackdrop'
import { CampusGround, curbs } from './CampusGround'
import { gameZone } from './GameZoneBuilding'
import { pondAndGazebo, gate, hangouts, meadow, plaza } from './campusLandmarks'
import { street } from './campusStreet'
import { CampusWater } from './CampusWater'
import { CampusSky } from './CampusSky'

function courtyard() {
  const kit = new CampusKit()
  for (const build of [curbs, plaza, gate, pondAndGazebo, meadow, hangouts, gameZone, street, backdrop]) build(kit)
  return kit.build()
}

export function Campus({ calm, lighting }: { calm: boolean; lighting: LightingMode }) {
  const kit = useMemo(courtyard, [])
  useEffect(() => () => kit.dispose(), [kit])
  return (
    <>
      <CampusSky kit={kit} mode={lighting} calm={calm} />
      <CampusGround />
      <primitive object={kit.root} />
      <CampusWater calm={calm} />
    </>
  )
}
