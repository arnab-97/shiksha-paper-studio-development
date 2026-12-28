import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getStudentSession } from '@/lib/student-session'
import type { Member, Notice, Role } from './types'

export const communityEnabled = () => process.env.STUDY_COMMUNITY_ENABLED !== 'false'
export type Identity = { role: Role; account: string }

export async function getCommunityIdentity(role: Role): Promise<Identity | null> {
  if (!communityEnabled()) return null
  if (role === 'student') {
    const session = await getStudentSession()
    return session ? { role, account: session.studentId } : null
  }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user && !user.is_anonymous ? { role, account: user.id } : null
}

const messages: Record<string, [number, string]> = {
  forbidden: [403, 'Community access is not enabled for this account.'],
  not_found: [404, 'This community item is not available.'],
  invalid: [400, 'Check the fields and try again.'],
  stale: [409, 'This item changed. Refresh to see the latest version.'],
  cooldown: [429, 'Please wait before submitting again.'],
  too_many_reports: [429, 'You have submitted several reports. Try again later.'],
}

export class CommunityError extends Error {
  constructor(readonly status: number, message: string, readonly retryAt?: string) { super(message) }
}

export function communityJson(body: object, status = 200, headers?: HeadersInit) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', ...headers } })
}

export function communityError(error: unknown) {
  if (!(error instanceof CommunityError)) return communityJson({ error: 'Community is temporarily unavailable.' }, 503)
  const retryAfter = error.retryAt ? Math.max(1, Math.ceil((Date.parse(error.retryAt) - Date.now()) / 1000)) : null
  return communityJson({ error: error.message, retryAt: error.retryAt }, error.status, retryAfter ? { 'Retry-After': String(retryAfter) } : undefined)
}

export async function communityRpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await createAdminClient().rpc(`study_community_${name}`, args)
  if (error?.code === 'PT409') throw new CommunityError(...messages.stale)
  if (error) throw new CommunityError(503, 'Community is temporarily unavailable.')
  if (data?.error) {
    const [status, message] = messages[data.error] ?? [503, 'Community is temporarily unavailable.']
    throw new CommunityError(status, message, typeof data.retryAt === 'string' ? data.retryAt : undefined)
  }
  return data as T
}

export function forMember<T>(name: string, identity: Identity, args?: Record<string, unknown>) {
  return communityRpc<T>(name, { ...args, p_role: identity.role, p_account: identity.account })
}

export function readCommunity<T>(identity: Identity, scope: string, target?: string, offset = 0) {
  if (scope === 'notices' || scope === 'unread') {
    return forMember<T>('notification_feed', identity, { p_unread_only: scope === 'unread', p_offset: offset })
  }
  return forMember<T>('read', identity, { p_scope: scope, p_target: target ?? null, p_offset: offset })
}

export async function communityMember(role: Role, knownAccount?: string) {
  if (!communityEnabled()) return null
  const identity = knownAccount ? { role, account: knownAccount } : await getCommunityIdentity(role)
  if (!identity) return null
  try {
    const { alias, displayName, cacheKey, role, moderator, safeguarding, retryAt } = await forMember<Member>('join', identity)
    if (identity.role === 'student') {
      const { data, error } = await createAdminClient().from('students').select('full_name').eq('id', identity.account).eq('is_active', true).maybeSingle()
      if (error) throw new CommunityError(503, 'Community is temporarily unavailable.')
      if (!data) return null
      return { alias, displayName: data.full_name as string, profileId: identity.account, cacheKey, role, moderator, safeguarding, retryAt }
    }
    return { alias, displayName, cacheKey, role, moderator, safeguarding, retryAt }
  }
  catch (error) {
    if (error instanceof CommunityError && error.status === 403) return null
    throw error
  }
}

export async function communityPageAccess(role: Role, account: string) {
  if (!communityEnabled()) return { status: 'closed' } as const
  try {
    const member = await communityMember(role, account)
    return member ? { status: 'ready', member } as const : { status: 'ineligible' } as const
  } catch (error) {
    if (!(error instanceof CommunityError) || error.status !== 503) throw error
    return { status: 'unavailable' } as const
  }
}

export async function communityNotices(identity: Identity, unreadOnly = false, offset = 0) {
  if (!communityEnabled()) return { unread: 0, rows: [] as Notice[] }
  try { return await readCommunity<{ unread: number; rows: Notice[] }>(identity, unreadOnly ? 'unread' : 'notices', undefined, offset) }
  catch (error) {
    if (error instanceof CommunityError && error.status === 403) return { unread: 0, rows: [] }
    throw error
  }
}
