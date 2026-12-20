'use client'

import Image from 'next/image'
import { useState } from 'react'

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase()
}

export function StudentAvatarImage({ name, version }: { name: string; version?: string | null }) {
  const [unavailable, setUnavailable] = useState(false)

  if (unavailable || version === null) return <span>{initialsOf(name)}</span>

  const src = `/api/student/avatar${version ? `?v=${encodeURIComponent(version)}` : ''}`

  return <Image unoptimized src={src} alt="" width={34} height={34} onError={() => setUnavailable(true)} />
}
