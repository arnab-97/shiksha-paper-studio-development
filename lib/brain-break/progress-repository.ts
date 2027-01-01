import { decodeProgress, emptyProgress, mergeProgress, type Progress } from './progress.ts'

export interface ProgressRepository {
  load(): Promise<Progress>
  save(update: (previous: Progress) => Progress): Promise<Progress>
  subscribe(listener: (value: Progress) => void): () => void
  available(): boolean
}

export function browserProgress(studentId: string): ProgressRepository {
  const key = `brain-break:v1:${studentId}`
  let snapshot = emptyProgress
  let available = true
  const read = () => {
    try { snapshot = mergeProgress(snapshot, decodeProgress(window.localStorage.getItem(key))) }
    catch { available = false }
    return snapshot
  }
  const save = (update: (previous: Progress) => Progress) => {
    snapshot = update(read())
    try { window.localStorage.setItem(key, JSON.stringify(snapshot)); available = true }
    catch { available = false }
    return snapshot
  }
  return {
    async load() { return read() },
    async save(update) {
      try { if (navigator.locks) return await navigator.locks.request(key, () => save(update)) }
      catch { /* Sandboxed frames may not grant Web Locks access. */ }
      return save(update)
    },
    subscribe(listener) {
      const changed = (event: StorageEvent) => {
        if (event.key === key) {
          snapshot = mergeProgress(snapshot, decodeProgress(event.newValue))
          listener(snapshot)
        }
      }
      window.addEventListener('storage', changed)
      return () => window.removeEventListener('storage', changed)
    },
    available: () => available,
  }
}
