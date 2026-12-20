export const buddies = {
  fox: { name: 'Pip', animal: 'Fox', coat: '#ca613a', soft: '#ffddb0', accent: '#9b4834', tip: 0 },
  owl: { name: 'Olive', animal: 'Owl', coat: '#8879b0', soft: '#e7d5f7', accent: '#efa642', tip: 1 },
  rabbit: { name: 'Clover', animal: 'Rabbit', coat: '#68a78d', soft: '#d4f0d3', accent: '#ac6475', tip: 2 },
  otter: { name: 'Pebble', animal: 'Otter', coat: '#945c41', soft: '#f6d1a7', accent: '#c18c78', tip: 3 },
} as const

export type BuddyId = keyof typeof buddies
export const buddyIds = ['fox', 'owl', 'rabbit', 'otter'] as const
export const buddyLabel = (id: BuddyId) => `${buddies[id].name} the ${buddies[id].animal}`

export function isBuddyId(value: unknown): value is BuddyId {
  return buddyIds.some(id => id === value)
}
