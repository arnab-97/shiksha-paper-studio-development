'use client'

import { cn } from '@/lib/utils'
import type { Member } from '@/lib/community/types'

const sizes = { sm: 'sc-avatar-sm', md: '', lg: 'sc-avatar-lg' } as const

export function CommunityAvatar({ alias, size = 'md' }: { alias?: string | null; size?: keyof typeof sizes }) {
  const badge = /^Study member ([A-F0-9]{12})$/.exec(alias ?? '')?.[1].slice(-2) ?? 'SC'
  return <span className={cn('sc-avatar', sizes[size])} aria-hidden="true"><span>{badge}</span></span>
}

export function MemberAvatar({ member, size = 'md' }: { member: Member; size?: keyof typeof sizes }) {
  return <CommunityAvatar alias={member.alias} size={size} />
}
