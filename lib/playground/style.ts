import type { Gender } from './types'

export const haircuts = {
  female: ['Ponytail', 'Shoulder length', 'Twin buns'],
  male: ['Side swept', 'Textured crop', 'Curly'],
  neutral: ['Shaggy', 'Bob', 'Short wave'],
}
export const hairColors = ['#261e26', '#422c25', '#6e4031', '#95502b', '#ac8050', '#dfbd84']
export const accents = ['#37ae97', '#7385e1', '#ed8469', '#b584d7', '#e6ac44', '#478ab8']
export const bags = ['#294967', '#654437', '#7d4261', '#356855', '#9c5d35', '#423d68']
export const emotes = ['Wave', 'Clap', 'Cheer', 'Dance', 'Thumbs up', 'Sit / Relax'] as const
export const icons = ['👋', '👏', '🙌', '💃', '👍', '🧘']
export type Emote = (typeof emotes)[number]
export type StylePrefs = {
  haircut: number
  hair: number
  accent: number
  backpack: number
  glasses: boolean
  cap: boolean
  scarf: boolean
  bow: boolean
}
export function styleFor(gender: Gender, value?: unknown): StylePrefs {
  const source = (value && typeof value === 'object' ? value : {}) as Partial<StylePrefs>
  const index = (n: unknown, fallback = 0, max = 6) =>
    typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < max ? n : fallback
  return {
    haircut: index(source.haircut, 0, 3),
    hair: index(source.hair, gender === 'female' ? 1 : 0),
    accent: index(source.accent, gender === 'female' ? 2 : gender === 'male' ? 1 : 0),
    backpack: index(source.backpack),
    glasses: source.glasses === true,
    cap: source.cap === true,
    scarf: source.scarf === true,
    bow: gender !== 'male' && source.bow === true,
  }
}
const key = (id: string) => 'courtyard:style:v1:' + id
export function loadStyle(id: string, gender: Gender) {
  try {
    return styleFor(gender, JSON.parse(localStorage.getItem(key(id)) ?? 'null'))
  } catch {
    return styleFor(gender)
  }
}
export function saveStyle(id: string, style: StylePrefs) {
  try {
    localStorage.setItem(key(id), JSON.stringify(style))
    return true
  } catch {
    return false
  }
}
