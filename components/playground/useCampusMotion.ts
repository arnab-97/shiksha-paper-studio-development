'use client'

import { useSyncExternalStore } from 'react'
import { buddyTabKey } from '@/app/student/pip-buddies'

const query = '(prefers-reduced-motion: reduce)'

function subscribe(update: () => void) {
  const media = window.matchMedia(query)
  media.addEventListener('change', update)
  window.addEventListener('focus', update)
  window.addEventListener('pageshow', update)
  return () => {
    media.removeEventListener('change', update)
    window.removeEventListener('focus', update)
    window.removeEventListener('pageshow', update)
  }
}

export function useCampusMotion(studentId: string) {
  return useSyncExternalStore(subscribe, () => {
    if (window.matchMedia(query).matches) return true
    try { return JSON.parse(sessionStorage.getItem(buddyTabKey(studentId)) ?? 'null')?.calm === true }
    catch { return false }
  }, () => true)
}
