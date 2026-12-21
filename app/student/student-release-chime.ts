const notes = [659.25, 783.99, 987.77]
const noteSpacing = 0.088
const noteDuration = 0.29

function playChime(audio: AudioContext) {
  const start = audio.currentTime + 0.01
  for (const [index, frequency] of notes.entries()) {
    const time = start + index * noteSpacing
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.type = 'sine'
    tone.frequency.value = frequency
    volume.gain.setValueAtTime(0, time)
    volume.gain.linearRampToValueAtTime(0.14, time + 0.012)
    volume.gain.exponentialRampToValueAtTime(0.001, time + noteDuration)
    volume.gain.linearRampToValueAtTime(0, time + noteDuration + 0.012)
    tone.connect(volume)
    volume.connect(audio.destination)
    tone.onended = () => { tone.disconnect(); volume.disconnect() }
    tone.start(time)
    tone.stop(time + noteDuration + 0.012)
  }
}

export function listenForStudentReleaseChime() {
  const workers = navigator.serviceWorker
  if (!workers || !('AudioContext' in window) || !('Notification' in window)) return

  let audio: AudioContext | undefined
  let nextChimeAt = 0
  const canPlay = () => Notification.permission === 'granted' && location.pathname !== '/student/login' && !document.hidden && document.hasFocus()

  const unlock = (event: Event) => {
    if (!event.isTrusted || !canPlay() || audio?.state === 'running') return
    try {
      audio ??= new AudioContext()
      void audio.resume().catch(() => undefined)
    } catch { /* The service worker will use the device sound. */ }
  }

  function onMessage(event: MessageEvent) {
    const port = event.ports[0]
    if (!port || !workers.controller || event.source !== workers.controller || event.data?.type !== 'student-release-chime') return
    try {
      if (!canPlay() || audio?.state !== 'running' || !(Date.now() < event.data.expiresAt)) {
        port.postMessage(false)
        return
      }
      if (audio.currentTime >= nextChimeAt) {
        playChime(audio)
        nextChimeAt = audio.currentTime + 0.5
      }
      port.postMessage(true)
    } catch {
      port.postMessage(false)
    } finally {
      port.close()
    }
  }

  window.addEventListener('click', unlock, true)
  window.addEventListener('keydown', unlock, true)
  workers.addEventListener('message', onMessage)
  return () => {
    window.removeEventListener('click', unlock, true)
    window.removeEventListener('keydown', unlock, true)
    workers.removeEventListener('message', onMessage)
    void audio?.close().catch(() => undefined)
  }
}
