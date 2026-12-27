export const buddies = {
  fox: { name: 'Aloysius', animal: 'Fox', coat: '#da682b', soft: '#ffdeb4', accent: '#9b4737', tip: 0 },
  owl: { name: 'Olive', animal: 'Owl', coat: '#8b75b7', soft: '#e7d7f2', accent: '#d99946', tip: 1 },
  rabbit: { name: 'Clover', animal: 'Rabbit', coat: '#61a78c', soft: '#d5edce', accent: '#a76176', tip: 2 },
  otter: { name: 'Pebble', animal: 'Otter', coat: '#986248', soft: '#f3cd9e', accent: '#bb826d', tip: 3 },
  puppy: { name: 'Puppy', animal: 'Puppy', coat: '#c88b56', soft: '#ffe0b0', accent: '#885033', tip: 0 },
} as const

export type BuddyId = keyof typeof buddies
export const buddyIds = ['fox', 'owl', 'rabbit', 'otter', 'puppy'] as const
export const buddyNicknameLimit = 28
export type BuddyPreference = { buddy: BuddyId; nickname: string }
export const buddyTabKey = (studentId: string) => `shiksha.study-buddy.v2.${studentId}`

export function isBuddyId(value: unknown): value is BuddyId {
  return buddyIds.some(id => id === value)
}
