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
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const src = `/api/student/avatar${version ? `?v=${encodeURIComponent(version)}` : ''}`
  const showFallback = version === null || state !== 'ready'

  return <>
    {showFallback && <span aria-hidden="true" className="field-avatar-initials">{initialsOf(name)}</span>}
    {version !== null && state !== 'unavailable' && <Image unoptimized src={src} alt="" width={34} height={34} loading="eager" className={showFallback ? 'field-avatar-pending' : undefined} onLoad={event => setState(event.currentTarget.naturalWidth ? 'ready' : 'unavailable')} onError={() => setState('unavailable')} />}
  </>
}
