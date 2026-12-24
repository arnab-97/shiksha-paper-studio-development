'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { communityDisplayName, type Member, type Role } from '@/lib/community/types'

export function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'SC'
  return parts.slice(0, 2).map(part => part[0]).join('').toUpperCase()
}

const sizes = { sm: 'sc-avatar-sm', md: '', lg: 'sc-avatar-lg' } as const

export function CommunityAvatar({ role, lookupId, version, name, size = 'md' }: {
  role: Role; lookupId?: string | null; version?: string | null; name?: string | null; size?: keyof typeof sizes
}) {
  const [failed, setFailed] = useState(false)
  const label = communityDisplayName({ displayName: name })
  const src = lookupId && version
    ? `/api/community/${role}/avatar?id=${encodeURIComponent(lookupId)}&v=${encodeURIComponent(version)}`
    : ''
  return <span className={cn('sc-avatar', sizes[size])} aria-hidden="true">
    {src && !failed
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
      : <span>{initialsOf(label)}</span>}
  </span>
}

export function MemberAvatar({ member, size = 'md' }: { member: Member; size?: keyof typeof sizes }) {
  const [failed, setFailed] = useState(false)
  const src = member.role === 'student' && member.avatarVersion && !failed
    ? `/api/student/avatar?v=${encodeURIComponent(member.avatarVersion)}`
    : ''
  return <span className={cn('sc-avatar', sizes[size])} aria-hidden="true">
    {src
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
      : <span>{initialsOf(communityDisplayName(member))}</span>}
  </span>
}
