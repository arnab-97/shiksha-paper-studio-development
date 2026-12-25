'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Maximize2, ShieldAlert, ShieldCheck, X } from 'lucide-react'

export type GuardEvent = { kind: string; detail?: string }

type GuardWarning = { level: 1 | 2 | 3; kind: string; message: string }

const SERIOUS = new Set(['tab_hidden', 'fullscreen_exit', 'window_blur', 'back_blocked', 'paste_blocked'])

const MESSAGES: Record<string, [string, string, string]> = {
  tab_hidden: ['Stay on this tab. Leaving it is recorded for your teacher.', 'You left the exam tab again. This is now flagged for your teacher.', 'Repeated tab switches are being logged for your teacher. Keep this tab open until you submit.'],
  fullscreen_exit: ['You left fullscreen. Enter fullscreen again to stay focused.', 'You left fullscreen again. This is recorded for your teacher.', 'Fullscreen exits are being logged for your teacher.'],
  window_blur: ['The exam window lost focus.', 'The window lost focus again. This is flagged for your teacher.', 'Repeated focus loss is being logged for your teacher.'],
  back_blocked: ['Going back is disabled during the exam.', 'The back button is still disabled. This is recorded.', 'Repeated back-button attempts are being logged for your teacher.'],
  paste_blocked: ['Pasting is turned off in this mode.', 'Pasting is still off. Repeated attempts are recorded.', 'Repeated paste attempts are being logged for your teacher.'],
  copy_blocked: ['Copying is turned off in this mode.', 'Copying is still off. Repeated attempts are recorded.', 'Repeated copy attempts are being logged for your teacher.'],
  cut_blocked: ['Cutting is turned off in this mode.', 'Cutting is still off. Repeated attempts are recorded.', 'Repeated cut attempts are being logged for your teacher.'],
  context_menu_blocked: ['Right-click is turned off in this mode.', 'Right-click is still off. Repeated attempts are recorded.', 'Repeated right-click attempts are being logged for your teacher.'],
  shortcut_blocked: ['That keyboard shortcut is disabled during this exam.', 'That shortcut is still disabled. Repeated attempts are recorded.', 'Repeated shortcut attempts are being logged for your teacher.'],
  offline: ['The connection was lost during the exam.', 'The connection was lost again. This is recorded.', 'Repeated connection loss is being logged for your teacher.'],
  auto_submit: ['Time is up. Your answers were submitted automatically.', 'Time is up. Your answers were submitted automatically.', 'Time is up. Your answers were submitted automatically.'],
}

const BLOCKED_KEYS = new Set(['c', 'v', 'x', 'a', 'u', 's', 'p'])

export function StrictExamGuard({ active, mode = 'exam', fullscreenPrompt = true, onEvent }: { active: boolean; mode?: 'exam' | 'sprint'; fullscreenPrompt?: boolean; onEvent?: (event: GuardEvent) => void }) {
  const [warning, setWarning] = useState<GuardWarning | null>(null)
  const [events, setEvents] = useState(0)
  const [fullscreen, setFullscreen] = useState(false)
  const [supported, setSupported] = useState(true)
  const onEventRef = useRef(onEvent)
  const activeRef = useRef(active)
  const strikesRef = useRef(0)
  const lastRef = useRef<Record<string, number>>({})
  const wasFullscreenRef = useRef(false)
  onEventRef.current = onEvent
  activeRef.current = active

  const report = useCallback((kind: string, detail?: string) => {
    if (!activeRef.current) return
    const now = Date.now()
    if (now - (lastRef.current[kind] ?? 0) < 900) return
    lastRef.current[kind] = now
    const serious = SERIOUS.has(kind)
    if (serious) strikesRef.current += 1
    const level: 1 | 2 | 3 = serious ? (strikesRef.current >= 3 ? 3 : strikesRef.current === 2 ? 2 : 1) : 1
    const messages = MESSAGES[kind] ?? ['Focus change recorded for your teacher.', 'Focus change recorded again.', 'Repeated focus changes are being logged for your teacher.']
    setEvents(count => count + 1)
    setWarning({ level, kind, message: messages[level - 1] })
    onEventRef.current?.({ kind, detail })
  }, [])

  useEffect(() => {
    setSupported(typeof document !== 'undefined' && Boolean(document.documentElement.requestFullscreen))
    const sync = () => {
      const now = Boolean(document.fullscreenElement)
      setFullscreen(now)
      if (activeRef.current && wasFullscreenRef.current && !now) report('fullscreen_exit')
      wasFullscreenRef.current = now
    }
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [report])

  useEffect(() => {
    if (!active) { setWarning(null); return }
    const isTyping = (target: EventTarget | null) => target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)
    const onCopy = (event: Event) => { event.preventDefault(); report('copy_blocked') }
    const onCut = (event: Event) => { event.preventDefault(); report('cut_blocked') }
    const onPaste = (event: Event) => { event.preventDefault(); report('paste_blocked') }
    const onContext = (event: Event) => { event.preventDefault(); report('context_menu_blocked') }
    const onDrag = (event: DragEvent) => { if (!(event.target instanceof HTMLInputElement && event.target.type === 'file')) event.preventDefault(); report('copy_blocked', 'drag blocked') }
    const onSelect = (event: Event) => { if (!isTyping(event.target)) event.preventDefault() }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'F12') { event.preventDefault(); report('shortcut_blocked', 'F12'); return }
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return
      const key = event.key.toLowerCase()
      if (!BLOCKED_KEYS.has(key)) return
      event.preventDefault()
      const kind = key === 'v' ? 'paste_blocked' : key === 'c' ? 'copy_blocked' : key === 'x' ? 'cut_blocked' : 'shortcut_blocked'
      report(kind, `${event.ctrlKey ? 'Ctrl' : 'Cmd'}+${key.toUpperCase()}`)
    }
    const onVisibility = () => { if (document.visibilityState === 'hidden') report('tab_hidden') }
    const onBlur = () => { if (document.visibilityState === 'visible') report('window_blur') }
    const onBeforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    const onPopState = () => { history.pushState({ examGuard: true }, ''); report('back_blocked') }

    document.addEventListener('copy', onCopy, true)
    document.addEventListener('cut', onCut, true)
    document.addEventListener('paste', onPaste, true)
    document.addEventListener('contextmenu', onContext, true)
    document.addEventListener('dragstart', onDrag, true)
    document.addEventListener('selectstart', onSelect, true)
    document.addEventListener('keydown', onKey, true)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', onBlur)
    window.addEventListener('beforeunload', onBeforeUnload)
    if (mode === 'exam') {
      history.pushState({ examGuard: true }, '')
      window.addEventListener('popstate', onPopState)
    }
    return () => {
      document.removeEventListener('copy', onCopy, true)
      document.removeEventListener('cut', onCut, true)
      document.removeEventListener('paste', onPaste, true)
      document.removeEventListener('contextmenu', onContext, true)
      document.removeEventListener('dragstart', onDrag, true)
      document.removeEventListener('selectstart', onSelect, true)
      document.removeEventListener('keydown', onKey, true)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('beforeunload', onBeforeUnload)
      if (mode === 'exam') window.removeEventListener('popstate', onPopState)
    }
  }, [active, mode, report])

  async function enterFullscreen() {
    try {
      await document.documentElement.requestFullscreen()
      wasFullscreenRef.current = true
      setFullscreen(true)
    } catch {
      setSupported(false)
    }
  }

  return <>
    {active && fullscreenPrompt && !fullscreen && <div className="exam-guard-bar" role="note">
      <ShieldCheck size={16} aria-hidden="true" />
      {supported
        ? <><p>Focus guard is on. Fullscreen keeps this {mode === 'sprint' ? 'sprint' : 'exam'} focused. Copying, pasting and tab switches are tracked.</p><button type="button" className="exam-guard-action" onClick={() => void enterFullscreen()}><Maximize2 size={15} aria-hidden="true" /> Enter fullscreen</button></>
        : <p>Fullscreen isn&apos;t available on this device. Copying, pasting and tab-switch tracking are still on.</p>}
    </div>}
    {warning && <div className={`exam-guard-warning exam-guard-level-${warning.level}`} role={warning.level >= 2 ? 'alert' : 'status'}>
      <ShieldAlert size={18} aria-hidden="true" />
      <div>
        <strong>{warning.level >= 3 ? 'Final warning' : warning.level === 2 ? 'Warning' : 'Focus guard'}</strong>
        <p>{warning.message}</p>
        <small>{events} {events === 1 ? 'integrity event' : 'integrity events'} recorded for your teacher this session.</small>
      </div>
      <button type="button" className="exam-guard-dismiss" onClick={() => setWarning(null)} aria-label="Dismiss focus warning"><X size={16} aria-hidden="true" /></button>
    </div>}
    <span className="sr-only" role="status" aria-live="polite">{warning?.message ?? ''}</span>
  </>
}
