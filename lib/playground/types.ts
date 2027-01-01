import { buddies, buddyNicknameLimit, isBuddyId, type BuddyId } from '../../app/student/pip-buddies.ts'

export const MAX_PROXIMITY_RADIUS = 8
export const CHAT_INTERVAL_MS = 1500
export const genders = ['male', 'female', 'neutral'] as const
export type Gender = typeof genders[number]
export type Point = [number, number, number]
export type Motion = 'idle' | 'walk' | 'run' | 'jump' | 'sit' | 'wave'
export type Companion = { petType: BuddyId | null; petNickname: string | null }
export type Profile = { userId: string; displayName: string; gender: Gender; level: number } & Companion

export function savedCompanion(buddy: unknown, nickname: unknown): Companion {
  const id = typeof buddy === 'string' ? buddy.trim().toLowerCase() : null
  if (!isBuddyId(id)) return { petType: null, petNickname: null }
  const name = typeof nickname === 'string' ? nickname.trim().slice(0, buddyNicknameLimit) : ''
  return { petType: id, petNickname: name || buddies[id].name }
}
export type Player = Profile & { position: Point; rotationY: number; animState: Motion; seatedGroupId: string | null; updatedAt: number }
export type Gate = { active: boolean; allowed: boolean; sprintComplete: boolean; checkedAt: string; exams: { id: string; title: string; endsAt: string | null }[] }
export type CampusGroup = { id: string; adminId: string; name: string; topic: string; seats: number; slot: number; members: { id: string; name: string; seat: number | null }[]; requests: { id: string; name: string }[]; requested: boolean }
export type Contact = { id: string; name: string; relationship: 'friend' | 'incoming' | 'outgoing' | 'classmate'; online: boolean; muted: boolean }
export type ChatMessage = { id: string; senderId: string; name: string; body: string; sentAt: number; groupId: string | null }
export type GameKind = 'quiz' | 'arena'
export type Match = { id: string; kind: GameKind; host: string; guest: string | null; invited: string | null; code: string; board: number[]; turns: number; status: 'waiting' | 'active' | 'done'; winner: number | null; scores: [number, number]; progress: [number, number]; deadline: number; streak: number }
export type Snapshot = { players: Player[]; groups: CampusGroup[]; contacts: Contact[]; messages: ChatMessage[]; matches: Match[] }
export type Action =
  | { kind: 'move'; position: Point; rotationY: number; animState: Motion }
  | { kind: 'chat'; text: string; groupId: string | null }
  | { kind: 'createGroup'; name: string; topic: string; seats: number }
  | { kind: 'requestGroup'; groupId: string; fromDrawer?: boolean }
  | { kind: 'disbandGroup' | 'leaveGroup' | 'seat' | 'stand'; groupId: string }
  | { kind: 'approveGroup' | 'declineGroup' | 'kick'; groupId: string; target: string }
  | { kind: 'friendRequest' | 'friendAccept' | 'friendDecline' | 'mute' | 'report'; target: string }
  | { kind: 'createMatch'; game: GameKind; target: string | null }
  | { kind: 'joinMatch'; code: string }
  | { kind: 'inviteMatch'; matchId: string; target: string }
  | { kind: 'playMatch'; matchId: string; value: number }
  | { kind: 'rematch' | 'leaveMatch'; matchId: string }
export const roomCodePattern = /^(?:[A-Z0-9]{6}|[A-F0-9]{8})$/
export const emptySnapshot: Snapshot = { players: [], groups: [], contacts: [], messages: [], matches: [] }
export const spawn: Point = [0, 0, 25]
export const playerFromProfile = (profile: Profile): Player => ({ ...profile, position: [Math.random() * 16 - 8, 0, 22 + Math.random() * 5], rotationY: Math.PI, animState: 'idle', seatedGroupId: null, updatedAt: Date.now() })
export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export const maskMessage = (text: string) => text.replace(/\b(fuck\w*|shit\w*|bitch\w*|asshole\w*|idiot\w*)\b/giu, word => '*'.repeat(word.length))
