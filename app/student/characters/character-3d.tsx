'use client'

import Image from 'next/image'
import type { PointerEvent } from 'react'

const MAX_TILT_X = 14
const MAX_TILT_Y = 18

export function Character3D({ src, unoptimized = false, className }: { src: string; unoptimized?: boolean; className?: string }) {
  function tilt(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width
    const y = (event.clientY - rect.top) / rect.height
    const style = event.currentTarget.style
    style.setProperty('--tilt-x', `${((0.5 - y) * MAX_TILT_X).toFixed(2)}deg`)
    style.setProperty('--tilt-y', `${((x - 0.5) * MAX_TILT_Y).toFixed(2)}deg`)
    style.setProperty('--sheen-x', `${(x * 100).toFixed(1)}%`)
    style.setProperty('--sheen-y', `${(y * 100).toFixed(1)}%`)
  }

  function settle(event: PointerEvent<HTMLDivElement>) {
    const style = event.currentTarget.style
    style.removeProperty('--tilt-x')
    style.removeProperty('--tilt-y')
  }

  return (
    <div className={['character-3d', className].filter(Boolean).join(' ')} onPointerMove={tilt} onPointerLeave={settle}>
      <div className="character-3d-tilt">
        <div className="character-3d-float">
          <Image src={src} alt="" width={300} height={300} sizes="150px" unoptimized={unoptimized} />
          <span className="character-3d-sheen" aria-hidden="true" />
        </div>
      </div>
      <span className="character-3d-shadow" aria-hidden="true" />
    </div>
  )
}
