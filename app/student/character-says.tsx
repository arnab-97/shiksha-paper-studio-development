'use client'

import { movement, pickPerch, travelFrames, travelDuration, type BuddyJourney } from './pip-perches'
import { ArrowUpRight, MessageCircle, NotebookPen, SlidersHorizontal, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import useSWR from 'swr'
import useSWRMutation from 'swr/mutation'
import { generalPipTips, validPipTips } from '@/lib/student-pip'
import { StudentChatClient } from './chat/student-chat-client'
import { buddies, buddyIds, buddyNicknameLimit, buddyTabKey, isBuddyId, type BuddyId, type BuddyPreference } from './pip-buddies'
import { BuddyIllustration, MascotArt } from './pip-mascot-art'
import { actionLength, buddySleepSchedule, deskBuddyState, isRestingBuddy, postExamRestMs, type BuddyState } from './pip-motion'
import { BuddyMovementPreview } from './pip-movement-preview'
import { christmasSeasonLabel, isChristmasSeason } from './christmas-season'

type Position = { x: number; y: number }
type Preferences = BuddyPreference & { position: Position | null; calm: boolean }
type PreferenceResponse = { preferences: BuddyPreference | null }
type PreferenceKey = readonly [string, string]

async function requestPreferences([url]: PreferenceKey, options?: { arg: BuddyPreference }): Promise<PreferenceResponse> {
  const response = await fetch(url, options ? {
    method: 'PUT', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options.arg),
  } : { cache: 'no-store' }).catch(() => null)
  const data = await response?.json().catch(() => null)
  if (!response?.ok || !data || typeof data !== 'object' || !('preferences' in data)) {
    throw new Error(data?.error || (options ? 'Could not save your buddy. Please try again.' : 'Could not load your saved buddy.'))
  }
  return data
}
type Gesture = { id: number; x: number; y: number; left: number; top: number; moved: boolean }
type Panel = 'chat' | 'customize' | 'note' | 'movement'
type Reaction = keyof typeof actionLength

const defaults: Preferences = { buddy: 'fox', nickname: '', position: null, calm: false }
const clamp = (value: number) => Math.max(0, Math.min(1, value))
const holdDelay = 525
const directions: Record<string, Position> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
}

function readPreferences(key: string): Preferences {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (!saved || !isBuddyId(saved.buddy)) return defaults
    const position = saved.position
    return {
      buddy: saved.buddy,
      calm: saved.calm === true,
      nickname: typeof saved.nickname === 'string' ? saved.nickname.trim().slice(0, buddyNicknameLimit) : '',
      position: Number.isFinite(position?.x) && Number.isFinite(position?.y) ? { x: clamp(position.x), y: clamp(position.y) } : null,
    }
  } catch { return defaults }
}

async function fetchTips([url]: readonly [string, string]) {
  const response = await fetch(url, { method: 'POST', cache: 'no-store' })
  if (!response.ok) throw new Error('Could not load study tips.')
  const data = await response.json()
  const tips = validPipTips(data.tips)
  if (!tips) throw new Error('Study tips are unavailable.')
  return { tips, ai: data.source === 'ai' }
}

export function CharacterSays({ studentId, examInProgress = false, submittedAt = null }: { studentId: string; examInProgress?: boolean; submittedAt?: number | null }) {
  const id = useId()
  const storageKey = buddyTabKey(studentId)
  const stage = useRef<HTMLDivElement>(null)
  const bounds = useRef<HTMLDivElement>(null)
  const widget = useRef<HTMLElement>(null)
  const face = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const returnToChat = useRef(false)
  const gesture = useRef<Gesture | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const suppressClick = useRef(false)
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const preferences = useRef(defaults)
  const [tabPrefs, setTabPrefs] = useState(defaults)
  const [systemMotionReduced, setSystemMotionReduced] = useState(true)
  const [clock, setClock] = useState<number | null>(null)
  const [reaction, setReaction] = useState<Reaction | null>(null)
  const [revision, setRevision] = useState(0)
  const [mounted, setMounted] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [chatOpened, setChatOpened] = useState(false)
  const [draftBuddy, setDraftBuddy] = useState<BuddyId>()
  const [draftNickname, setDraftNickname] = useState<string>()
  const [saveError, setSaveError] = useState('')
  const [saveSuccess, setSaveSuccess] = useState('')
  const [savedPreferenceOverride, setSavedPreferenceOverride] = useState<BuddyPreference | null>(null)
  const [reply, setReply] = useState('')
  const savePending = useRef(false)
  const preferenceKey = ['/api/student/pip/preferences', studentId] as const
  const { data: saved, isLoading: loadingPreferences, error: loadError } = useSWR(preferenceKey, requestPreferences, { shouldRetryOnError: false })
  const { trigger: savePreferences, isMutating: saving } = useSWRMutation(preferenceKey, requestPreferences, {
    populateCache: true, revalidate: false,
  })
  const prefs = { ...tabPrefs, ...saved?.preferences, ...savedPreferenceOverride }
  const reducedMotion = systemMotionReduced || prefs.calm
  const christmas = clock !== null && isChristmasSeason(new Date(clock))
  const ambientState = clock === null ? examInProgress ? 'exam_focus' : 'idle' : deskBuddyState(clock, examInProgress, submittedAt)
  const resting = isRestingBuddy(ambientState)
  const state: BuddyState = dragging ? 'dragging' : reaction === 'landing' ? 'landing' : resting ? ambientState : reaction ?? ambientState
  const choice = draftBuddy ?? prefs.buddy
  const nickname = draftNickname ?? prefs.nickname
  const name = prefs.nickname || buddies[prefs.buddy].name
  const { data } = useSWR(mounted ? ['/api/student/pip', studentId] as const : null, fetchTips, {
    shouldRetryOnError: false, revalidateOnFocus: false, revalidateOnReconnect: false, revalidateIfStale: false,
  })
  const tip = (data?.tips ?? generalPipTips)[buddies[prefs.buddy].tip]

  const clearHold = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
  }, [])

  const clearTap = useCallback(() => {
    if (tapTimer.current !== null) clearTimeout(tapTimer.current)
    tapTimer.current = null
  }, [])

  function react(next: Reaction) {
    if (reactionTimer.current !== null) clearTimeout(reactionTimer.current)
    setReaction(next)
    setRevision(value => value + 1)
    reactionTimer.current = setTimeout(() => { reactionTimer.current = null; setReaction(null) }, actionLength[next])
  }

  function updateTab(patch: Partial<Pick<Preferences, 'position' | 'calm'>>, persist = true) {
    const value = { ...preferences.current, ...patch }
    preferences.current = value
    setTabPrefs(value)
    if (persist) {
      try { sessionStorage.setItem(storageKey, JSON.stringify(value)) } catch { /* The mounted widget still keeps the settings. */ }
    }
  }

  const openPanel = useCallback((next: Panel, source?: HTMLElement) => {
    clearTap()
    if (!dialog.current?.open) opener.current = source ?? face.current
    if (next === 'chat') setChatOpened(true)
    if (next === 'customize') {
      returnToChat.current = dialog.current?.dataset.panel === 'chat'
      setDraftBuddy(undefined)
      setDraftNickname(undefined)
      setSaveError('')
      setSaveSuccess('')
    }
    setPanel(next)
  }, [clearTap])

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>
    const update = () => {
      clearTimeout(timeout)
      const now = Date.now()
      setClock(now)
      const deadlines = submittedAt === null ? [] : [submittedAt + actionLength.celebrate, submittedAt + postExamRestMs]
      const delay = Math.min(60_000 - now % 60_000, ...deadlines.filter(deadline => deadline > now).map(deadline => deadline - now))
      timeout = setTimeout(update, delay)
    }
    update()
    document.addEventListener('visibilitychange', update)
    return () => { clearTimeout(timeout); document.removeEventListener('visibilitychange', update) }
  }, [submittedAt])

  useEffect(() => {
    if (resting || examInProgress) clearTap()
  }, [clearTap, examInProgress, resting])

  useEffect(() => {
    const saved = readPreferences(storageKey)
    preferences.current = saved
    setTabPrefs(saved)
    setMounted(true)
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const syncMotion = () => setSystemMotionReduced(motion.matches)
    const openFromHash = () => {
      if (location.hash !== '#pip-chat') return
      history.replaceState(history.state, '', `${location.pathname}${location.search}`)
      openPanel('chat')
    }
    const viewport = window.visualViewport
    const element = stage.current
    const resize = () => {
      if (!viewport || !element) return
      for (const [key, value] of Object.entries({ vw: viewport.width, vh: viewport.height, vx: viewport.offsetLeft, vy: viewport.offsetTop })) {
        element.style.setProperty(`--pip-${key}`, `${value}px`)
      }
    }
    syncMotion()
    resize()
    openFromHash()
    motion.addEventListener('change', syncMotion)
    viewport?.addEventListener('resize', resize)
    viewport?.addEventListener('scroll', resize)
    window.addEventListener('hashchange', openFromHash)
    return () => {
      clearHold()
      clearTap()
      if (reactionTimer.current !== null) clearTimeout(reactionTimer.current)
      motion.removeEventListener('change', syncMotion)
      viewport?.removeEventListener('resize', resize)
      viewport?.removeEventListener('scroll', resize)
      window.removeEventListener('hashchange', openFromHash)
    }
  }, [clearHold, clearTap, openPanel, storageKey])

  useLayoutEffect(() => {
    if (!panel || !dialog.current) return
    if (!dialog.current.open) dialog.current.showModal()
    closeButton.current?.focus({ preventScroll: true })
  }, [panel])

  function place(left: number, top: number, persist: boolean) {
    const available = bounds.current?.getBoundingClientRect()
    const box = widget.current?.getBoundingClientRect()
    if (!available || !box) return null
    settleHome()
    const width = Math.max(0, available.width - box.width)
    const height = Math.max(0, available.height - box.height)
    const x = width > 0 ? clamp((left - available.left) / width) : 0
    const y = height > 0 ? clamp((top - available.top) / height) : 0
    updateTab({ position: { x, y } }, persist)
    return { left: available.left + x * width, top: available.top + y * height, label: 'the desk' }
  }

  function startGesture(event: PointerEvent<HTMLButtonElement>) {
    const box = widget.current?.getBoundingClientRect()
    if (!box || !event.isPrimary || event.button !== 0) return
    clearHold()
    suppressClick.current = false
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: box.left, top: box.top, moved: false }
    const source = event.currentTarget
    source.setPointerCapture(event.pointerId)
    timer.current = setTimeout(() => {
      gesture.current = null
      timer.current = null
      suppressClick.current = true
      openPanel('customize', source)
    }, holdDelay)
  }

  function moveGesture(event: PointerEvent<HTMLButtonElement>) {
    const active = gesture.current
    if (active?.id !== event.pointerId) return
    const dx = event.clientX - active.x
    const dy = event.clientY - active.y
    if (!active.moved && Math.hypot(dx, dy) < 9) return
    clearHold()
    clearTap()
    active.moved = true
    suppressClick.current = true
    setDragging(true)
    place(active.left + dx, active.top + dy, false)
  }

  function endGesture(event: PointerEvent<HTMLButtonElement>) {
    const active = gesture.current
    if (active?.id !== event.pointerId) return
    clearHold()
    gesture.current = null
    if (active.moved) {
      updateTab({ position: preferences.current.position })
      if (event.type !== 'pointercancel') react('landing')
    }
    setDragging(false)
  }

  function handleFaceKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault()
      openPanel('customize', event.currentTarget)
      return
    }
    const delta = directions[event.key]
    const el = widget.current, area = bounds.current?.getBoundingClientRect(), box = el?.getBoundingClientRect()
    if (!delta || !el || !area || !box) return
    event.preventDefault()
    clearTap()
    const step = event.shiftKey ? 48 : 16
    const current = !perch && preferences.current.position
    const left = current ? area.left + current.x * Math.max(0, area.width - box.width) : box.left
    const top = current ? area.top + current.y * Math.max(0, area.height - box.height) : box.top
    const spot = place(left + delta.x * step, top + delta.y * step, true)
    if (spot && (spot.left !== left || spot.top !== top)) travel(el, area, box, spot, 460)
  }

  const flight = useRef<Animation | null>(null)
  const turns = useRef(0)
  const [perch, setPerch] = useState<{ left: number; top: number; label: string } | null>(null)
  const [journey, setJourney] = useState<BuddyJourney | null>(null)
  const settleHome = useCallback(() => {
    flight.current?.cancel()
    flight.current = null
    setJourney(null)
    setPerch(null)
  }, [])
  const perched = perch !== null
  useEffect(() => {
    if (perched) window.addEventListener('scroll', settleHome, true)
    window.addEventListener('resize', settleHome)
    window.visualViewport?.addEventListener('resize', settleHome)
    return () => {
      if (perched) window.removeEventListener('scroll', settleHome, true)
      window.removeEventListener('resize', settleHome)
      window.visualViewport?.removeEventListener('resize', settleHome)
    }
  }, [perched, settleHome])
  useEffect(() => () => { flight.current?.cancel() }, [])
  useEffect(() => {
    if (!reducedMotion) return
    clearTap()
    if (flight.current) settleHome()
  }, [clearTap, reducedMotion, settleHome])

  function travel(el: HTMLElement, area: DOMRect, box: DOMRect, spot: { left: number; top: number; label: string }, duration: number) {
    if (reducedMotion) {
      el.animate([{ opacity: .66 }, { opacity: 1 }], { duration: 150 })
      return
    }
    const animation = el.animate(travelFrames(prefs.buddy, box, spot, area), { duration })
    flight.current = animation
    setJourney({ direction: spot.left < box.left ? -1 : 1, duration, progress: () => Number(animation.currentTime ?? 0) / duration })
    animation.onfinish = () => {
      if (flight.current !== animation) return
      flight.current = null
      setJourney(null)
    }
  }

  function explore() {
    const el = widget.current, area = bounds.current?.getBoundingClientRect()
    const root = document.getElementById('student-main')
    if (!el || !area || !root || flight.current) return
    const box = el.getBoundingClientRect()
    const spot = pickPerch(root, area, box, turns.current++, prefs.buddy)
    if (!spot) return
    setPerch({ left: spot.left - area.left, top: spot.top - area.top, label: spot.label })
    travel(el, area, box, spot, travelDuration[prefs.buddy])
  }

  function petOrExplore(multiTap: boolean) {
    if (resting || flight.current || state === 'celebrate') return
    if (examInProgress) { react('petted'); return }
    if (multiTap || tapTimer.current !== null) {
      clearTap()
      react('rapid_tap')
      return
    }
    react('petted')
    tapTimer.current = setTimeout(() => {
      tapTimer.current = null
      if (!gesture.current) explore()
    }, actionLength.petted)
  }

  const { position } = prefs
  const peeking = !perch && !position
  const buddyLabel = resting ? `${name} is ${ambientState === 'night_sleep' ? 'asleep' : 'resting'}` : `${movement[prefs.buddy]} with ${name}`
  return <div className="pip-stage" ref={stage}>
    <div className="pip-bounds">
      <div className="pip-drag-bounds" ref={bounds} />
      <aside
        aria-label="Study buddy"
        className="pip-widget"
        data-ready={mounted}
        data-dragging={dragging}
        ref={widget}
        data-peeking={peeking}
        data-moving={!!journey}
        data-state={state}
        data-reduced={reducedMotion}
        data-season={christmas ? 'christmas' : undefined}
        style={perch ? { left: perch.left, top: perch.top, right: 'auto', bottom: 'auto' } : position ? { left: `${position.x * 100}%`, top: `${position.y * 100}%`, transform: `translate(${-position.x * 100}%, ${-position.y * 100}%)`, right: 'auto', bottom: 'auto' } : undefined}
      >
        <div className="pip-dock">
          {peeking && <button type="button" className="pip-message" data-reply={!!reply} aria-haspopup="dialog" onClick={event => openPanel('note', event.currentTarget)}>
            <span className="pip-message-heading"><NotebookPen size={15} aria-hidden="true" />{reply ? 'A reply for you' : 'A study note'}<ArrowUpRight size={16} className="pip-note-arrow" aria-hidden="true" /></span>
            <span className="pip-message-text">{reply || tip}</span>
            <span className="pip-message-preview">{reply ? 'Read reply' : 'Read tip'}</span>
          </button>}
          <button
            type="button" ref={face} className="pip-face" title={buddyLabel} aria-label={buddyLabel} aria-describedby={`${id}-gesture`}
            onPointerDown={startGesture} onPointerMove={moveGesture} onPointerUp={endGesture} onLostPointerCapture={endGesture} onPointerCancel={endGesture}
            onKeyDown={handleFaceKey} onContextMenu={event => { event.preventDefault(); clearHold(); gesture.current = null; setDragging(false); suppressClick.current = true; openPanel('customize', event.currentTarget) }}
            onClick={event => { if (event.detail > 0 && suppressClick.current) return; petOrExplore(event.detail > 1) }}
          >
            <span className="pip-name-tag"><span className="pip-name-dot" aria-hidden="true" /><span className="truncate">{name}</span></span>
          </button>
          <MascotArt id={prefs.buddy} reducedMotion={reducedMotion} peeking={peeking} journey={journey} state={journey && !dragging ? 'idle' : state} revision={revision} christmas={christmas} active={!panel && mounted && clock !== null} />
          <span id={`${id}-gesture`} className="sr-only">{resting ? 'Your buddy stays quiet while resting.' : examInProgress ? 'Tap once to pet your buddy.' : 'Tap once to pet and explore, or twice quickly for zoomies.'} Drag or use the arrow keys to move 16 pixels. Hold Shift with an arrow key to move 48 pixels. Press and hold or use the context menu to open Buddy settings.</span>
        </div>
        <span className="sr-only" role="status">{perch && !journey ? `${name} landed by ${perch.label}.` : reply ? `${name} has replied. Open chat to read the message.` : ''}</span>
      </aside>
      <button className="pip-chat-launch" type="button" aria-haspopup="dialog" aria-label={`Chat with ${name}`} onClick={event => openPanel('chat', event.currentTarget)}><MessageCircle size={17} aria-hidden="true" />{reply ? 'Read reply' : 'Buddy chat'}</button>
    </div>

    <dialog ref={dialog} className="pip-dialog" data-panel={panel} aria-labelledby={`${id}-title`} data-lenis-prevent
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}
      onClose={() => { setPanel(null); opener.current?.focus({ preventScroll: true }); opener.current = null }}>
      <div className="pip-dialog-surface">
        <header className="pip-dialog-header">
          <span className="pip-dialog-avatar"><BuddyIllustration id={prefs.buddy} christmas={christmas} /></span>
          <div className="pip-dialog-title"><p>{panel === 'customize' ? 'Make it yours' : 'Your study buddy'}</p><h2 id={`${id}-title`}>{panel === 'movement' ? 'Buddy movement lab' : panel === 'customize' ? 'Personalize your buddy' : panel === 'note' ? `A note from ${name}` : `Chat with ${name}`}</h2></div>
          {panel === 'chat' && <button type="button" className="pip-dialog-icon" aria-label="Personalize buddy" onClick={() => openPanel('customize')}><SlidersHorizontal size={18} aria-hidden="true" /></button>}
          <button ref={closeButton} type="button" className="pip-dialog-icon" aria-label="Close dialog" onClick={() => dialog.current?.close()}><X size={21} aria-hidden="true" /></button>
        </header>
        {panel === 'note' && <div className="pip-note-detail">
          <p>{reply || tip}</p>
          <button type="button" className="pip-save" onClick={() => openPanel('chat')}>Chat with {name}</button>
        </div>}
        {chatOpened && <div className="pip-chat-body" hidden={panel !== 'chat'}>
          <StudentChatClient name={name} buddy={prefs.buddy} active={panel === 'chat'} tip={tip} aiTip={data?.ai ?? false} onReply={setReply} />
        </div>}
        {panel === 'movement' && <BuddyMovementPreview buddy={choice} reducedMotion={reducedMotion} christmas={christmas} onBack={() => setPanel('customize')} />}
        {panel === 'customize' && <form className="pip-customize" onSubmit={async event => {
          event.preventDefault()
          if (savePending.current || loadingPreferences) return
          const form = event.currentTarget
          const goBackToChat = returnToChat.current
          savePending.current = true
          setSaveError('')
          setSaveSuccess('')
          try {
            const result = await savePreferences({ buddy: choice, nickname: nickname.trim() })
            if (!form.isConnected || !dialog.current?.open) return
            const persisted = result.preferences ?? { buddy: choice, nickname: nickname.trim() }
            const updated = { ...preferences.current, ...persisted }
            preferences.current = updated
            setTabPrefs(updated)
            setSavedPreferenceOverride(persisted)
            setDraftBuddy(undefined)
            setDraftNickname(undefined)
            setSaveSuccess(`${buddies[persisted.buddy].animal} is saved to your account. Pip has updated on your Study Desk.`)
            if (goBackToChat) openPanel('chat')
          } catch (error) {
            if (form.isConnected) setSaveError(error instanceof Error ? error.message : 'Could not save your buddy. Please try again.')
          } finally {
            savePending.current = false
          }
        }}>
          <fieldset disabled={saving || loadingPreferences}>
            <legend>Choose a character</legend>
            <div className="pip-characters">
              {buddyIds.map(buddy => <label key={buddy} className="pip-character-option">
                <input className="sr-only" type="radio" name={`${id}-character`} value={buddy} checked={choice === buddy} onChange={() => { setDraftBuddy(buddy); setSaveError(''); setSaveSuccess('') }} />
                <span className="pip-option-art"><BuddyIllustration id={buddy} christmas={christmas} /></span>
                <strong>{buddies[buddy].animal}</strong>{buddy !== 'puppy' && <span>{buddies[buddy].name}</span>}
              </label>)}
            </div>
          </fieldset>
          <label className="pip-nickname" htmlFor={`${id}-name`}>Buddy nickname<input id={`${id}-name`} value={nickname} maxLength={buddyNicknameLimit} placeholder={buddies[choice].name} disabled={saving || loadingPreferences} aria-describedby={`${id}-hint`} onChange={event => { setDraftNickname(event.target.value); setSaveError(''); setSaveSuccess('') }} /></label>
          <p className="pip-customize-hint" id={`${id}-hint`}>Your character and nickname are saved to your student account. Leave the nickname blank to use the character&apos;s name.</p>
          {loadError && !saved && <p className="pip-customize-hint" role="status">Could not load your saved buddy. You can choose and save it again.</p>}
          {saveError && <p className="pip-customize-hint" role="alert">{saveError}</p>}
          {saveSuccess && <p className="pip-save-success" role="status">{saveSuccess}</p>}
          {christmas && <p className="pip-customize-hint">Christmas portraits · {christmasSeasonLabel}, India time</p>}
          <label className="pip-switch"><input type="checkbox" checked={prefs.calm} onChange={event => { settleHome(); updateTab({ calm: event.target.checked }) }} aria-describedby={`${id}-motion`} />Calm motion</label>
          <p className="pip-customize-hint" id={`${id}-motion`}>{systemMotionReduced ? 'Your device already requests reduced motion.' : 'Use gentle fades and smaller movements in this tab.'}</p>
          <p className="pip-customize-hint"><strong>Default sleep hours:</strong> {buddySleepSchedule.label} (India time).</p>
          <footer className="pip-customize-footer">
            <button type="button" className="pip-reset" onClick={() => openPanel('movement')}>Movement lab</button>
            <button type="button" className="pip-reset" onClick={() => { settleHome(); updateTab({ position: null }) }} disabled={!position && !perch}>Reset position</button>
            <button type="submit" className="pip-save" disabled={saving || loadingPreferences}>{saving ? 'Saving…' : loadingPreferences ? 'Loading…' : 'Save buddy'}</button>
          </footer>
        </form>}
      </div>
    </dialog>
  </div>
}
