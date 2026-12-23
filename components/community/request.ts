import type { Role } from '@/lib/community/types'

export class RequestError extends Error {
  constructor(message: string, readonly status: number, readonly retryAt?: string) { super(message) }
}

export function communityPath(role: Role) { return role === 'student' ? '/student/community' : '/community' }

export async function communityRequest<T>(role: Role, scope: string, payload?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/community/${role}/${scope}`, {
    cache: 'no-store', signal,
    ...(payload ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) } : {}),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw new RequestError(data?.error || 'Could not connect to the community.', response.status, data?.retryAt)
  return data as T
}
