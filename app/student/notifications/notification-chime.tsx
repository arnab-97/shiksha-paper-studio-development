'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'

let context: AudioContext | undefined
let soundEnabled = true
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const getEnabled = () => soundEnabled
const enabledOnServer = () => true

function unlockAudio() {
  if (!soundEnabled || !('AudioContext' in window)) return
  try {
    context ??= new AudioContext()
    if (context.state !== 'running') void context.resume().catch(() => undefined)
  } catch {}
}

function playChime() {
  if (!soundEnabled || context?.state !== 'running' || document.visibilityState !== 'visible' || !document.hasFocus()) return
  const audio = context
  const time = audio.currentTime
  for (const [index, frequency] of [660, 880].entries()) {
    const start = time + index * .085
    const note = audio.createOscillator()
    const volume = audio.createGain()
    note.type = 'sine'
    note.frequency.value = frequency
    volume.gain.setValueAtTime(0, start)
    volume.gain.linearRampToValueAtTime(.036, start + .02)
    volume.gain.exponentialRampToValueAtTime(.001, start + .14)
    note.connect(volume).connect(audio.destination)
    note.onended = () => { note.disconnect(); volume.disconnect() }
    note.start(start)
    note.stop(start + .16)
  }
}

export function useNotificationChime(unread: number | undefined) {
  const previous = useRef<number | undefined>(undefined)
  useEffect(() => {
    window.addEventListener('pointerup', unlockAudio)
    window.addEventListener('keydown', unlockAudio)
    return () => {
      window.removeEventListener('pointerup', unlockAudio)
      window.removeEventListener('keydown', unlockAudio)
    }
  }, [])
  useEffect(() => {
    if (unread === undefined) return
    if (previous.current !== undefined && unread > previous.current) playChime()
    previous.current = unread
  }, [unread])
}

export function NotificationSoundControl() {
  const enabled = useSyncExternalStore(subscribe, getEnabled, enabledOnServer)
  return <label className="ntf-sound-control"><input type="checkbox" checked={enabled} onChange={event => {
    soundEnabled = event.target.checked
    if (soundEnabled) unlockAudio()
    listeners.forEach(listener => listener())
  }} /> In-app notification chime</label>
}
