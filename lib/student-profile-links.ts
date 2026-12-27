export const studentProfileUsername = /^[a-z0-9][a-z0-9_-]{2,23}$/
export const studentProfileId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
export const studentBadgeId = /^[a-z0-9-]{1,48}$/

export const studentProfilePath = (id: string, username?: string | null) => `/student/profile/${username || id}`

export function profileLoginDestination(value: unknown) {
  if (typeof value !== 'string' || value.length > 130) return null
  const match = /^\/student\/profile\/([^/?#]+)(?:\?badge=([a-z0-9-]{1,48}))?$/.exec(value)
  if (!match || match[0] !== value) return null
  const segment = match[1]
  return studentProfileUsername.test(segment) || studentProfileId.test(segment) ? value : null
}
