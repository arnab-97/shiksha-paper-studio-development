'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { catalog, remix } from '@/lib/brain-break/catalog'
import { browserProgress } from '@/lib/brain-break/progress-repository'
import { canSkip, emptyProgress, levelStatus, updateProgress } from '@/lib/brain-break/progress'
import { newYear2027, type Action, type Attempt, type Game, type Level, type Receipt, type Stats } from '@/lib/brain-break/types'
import { Hub, LevelMap } from './brain-break-map'
import { Play, Results, type RewardState } from './brain-break-play'
import { useBrainSound } from './brain-break-sound'

const endpoint = '/api/student/brain-break/attempts'
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]
const post = (body: object) => fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8500) })
type Run = { level: Level; attempt: Attempt; preview: boolean; ranked: boolean }
type Screen = { type: 'hub' } | { type: 'map'; game: Game; chapter: number } | { type: 'starting'; level: Level } | { type: 'play'; run: Run } | { type: 'results'; run: Run; stats: Stats; trace: Action[] }

export default function BrainBreakArcade({ studentId, season, canPreview }: { studentId: string; season: boolean; canPreview: boolean }) {
  const router = useRouter()
  const root = useRef<HTMLDivElement>(null)
  const generation = useRef(0)
  const pendingSkip = useRef<Promise<unknown>>(undefined)
  const active = useRef<Run | null>(null)
  const lastClear = useRef<string | null>(null)
  const [screen, setScreen] = useState<Screen>({ type: 'hub' })
  const [progress, setProgress] = useState(emptyProgress)
  const [loaded, setLoaded] = useState(false)
  const [preview, setPreview] = useState(false)
  const [notice, setNotice] = useState('')
  const [reward, setReward] = useState<RewardState>({ status: 'practice' })
  const store = useMemo(() => browserProgress(studentId), [studentId])
  const sound = useBrainSound(studentId)

  useEffect(() => {
    let mounted = true
    void store.load().then(value => { if (mounted) { setProgress(value); setLoaded(true) } })
    const unsubscribe = store.subscribe(setProgress)
    return () => {
      mounted = false
      generation.current++
      unsubscribe()
      const run = active.current
      active.current = null
      if (run && !run.preview && run.level.pack !== 'remix') void store.save(previous => updateProgress(previous, run.level, 'abandon'))
    }
  }, [store])

  useLayoutEffect(() => {
    if (!loaded) return
    root.current?.parentElement?.scrollTo({ top: 0 })
    root.current?.querySelector<HTMLElement>('[data-bb-heading]')?.focus({ preventScroll: true })
  }, [screen.type, loaded])

  function abandon() {
    const run = active.current
    active.current = null
    if (!run || run.preview || run.level.pack === 'remix') return
    return store.save(previous => updateProgress(previous, run.level, 'abandon'))
  }

  function map(game: Game, chapter: number) {
    const operation = ++generation.current
    void abandon()?.then(saved => { if (operation === generation.current) setProgress(saved) })
    setNotice('')
    setScreen({ type: 'map', game, chapter: chapter || 1 })
  }

  async function start(level: Level) {
    if (!preview && level.pack === 'ny2027' && (!season || !newYear2027(Date.now()))) {
      setNotice('The New Year 2027 pack is no longer available.')
      return
    }
    if (!preview && level.pack !== 'remix' && levelStatus(progress, level, season) === 'locked') return
    setNotice('')
    const operation = ++generation.current
    sound.unlock()
    setScreen({ type: 'starting', level })
    const localAttempt = { id: `local-${randomSeed()}`, seed: randomSeed() }
    let attempt = localAttempt, ranked = false
    if (!preview && level.pack !== 'remix') {
      try {
        await abandon()
        await pendingSkip.current
        if (operation !== generation.current) return
        const response = await post({ kind: 'start', levelId: level.id })
        if (response.ok) { attempt = (await response.json()).attempt; ranked = true }
      } catch { /* A network outage must not block local puzzles. */ }
      if (operation !== generation.current) return
      const saved = await store.save(previous => updateProgress(previous, level, 'attempt'))
      if (operation !== generation.current) return
      setProgress(saved)
    }
    if (operation === generation.current) {
      const run = { level, attempt, preview, ranked }
      active.current = run
      setScreen({ type: 'play', run })
    }
  }

  async function skip(level: Level) {
    if (preview || !canSkip(progress, level, season)) return
    const operation = generation.current
    const saved = await store.save(previous => canSkip(previous, level, season) ? updateProgress(previous, level, 'skip') : previous)
    if (operation !== generation.current) return
    setProgress(saved)
    setNotice(`Level ${level.number} skipped for now.`)
    pendingSkip.current = Promise.resolve(pendingSkip.current).then(() => post({ kind: 'skip', levelId: level.id })).catch(() => {})
  }

  async function verify(run: Run, trace: Action[]) {
    const operation = generation.current
    setReward({ status: 'waiting' })
    try {
      const response = await post({ kind: 'finish', attemptId: run.attempt.id, actions: trace })
      if (!response.ok) {
        if (operation === generation.current) setReward({ status: response.status === 409 ? 'expired' : 'error' })
        return
      }
      const receipt: Receipt = (await response.json()).receipt
      if (receipt.xp || receipt.stars) router.refresh()
      if (operation === generation.current) setReward({ status: 'confirmed', receipt })
    } catch {
      if (operation === generation.current) setReward({ status: 'error' })
    }
  }

  function finish(run: Run, stats: Stats, trace: Action[], showResults = true) {
    if (showResults) setScreen({ type: 'results', run, stats, trace })
    if (lastClear.current === run.attempt.id) return
    lastClear.current = run.attempt.id
    active.current = null
    sound.play(stats.stars)
    const operation = generation.current
    if (!run.preview && run.level.pack !== 'remix') void store.save(previous => updateProgress(previous, run.level, stats)).then(saved => {
      if (operation === generation.current) setProgress(saved)
    })
    if (run.ranked) void verify(run, trace)
    else setReward({ status: run.preview ? 'preview' : 'practice' })
  }

  const next = screen.type === 'results' && screen.run.level.pack !== 'remix' ? catalog[screen.run.level.game].find(level => level.pack === screen.run.level.pack && level.number === screen.run.level.number + 1 && (preview || levelStatus(progress, level, season) !== 'locked')) ?? null : null
  return <div ref={root} className="bb-content" onKeyDown={event => {
    if (screen.type !== 'play' || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key >= '1' && event.key <= '6' && !(event.target instanceof HTMLInputElement) && !event.defaultPrevented) root.current?.querySelector<HTMLButtonElement>(`[aria-keyshortcuts="${event.key}"]`)?.click()
  }}>
    {!loaded ? <p className="bb-loading" role="status">Opening the atlas…</p> : <>
      {preview && screen.type !== 'hub' && <p className="bb-preview-banner">Dev Preview · no mastery or Study Desk rewards</p>}
      {screen.type === 'hub' && <Hub progress={progress} season={season} preview={preview} canPreview={canPreview} setPreview={setPreview} open={map} start={level => void start(level)} storage={store.available()} />}
      {screen.type === 'map' && <LevelMap game={screen.game} chapter={screen.chapter} progress={progress} season={season} preview={preview} onChapter={chapter => setScreen({ ...screen, chapter })} onHub={() => setScreen({ type: 'hub' })} onStart={level => void start(level)} onRemix={() => void start(remix(screen.game, randomSeed()))} onSkip={level => void skip(level)} />}
      {screen.type === 'starting' && <div className="bb-loading"><button type="button" onClick={() => map(screen.level.game, screen.level.chapter)}><ArrowLeft size={17} aria-hidden="true" /> Level map</button><h2 tabIndex={-1} data-bb-heading className="font-serif">Opening {screen.level.title}…</h2><p role="status">Getting your puzzle ready.</p></div>}
      {screen.type === 'play' && <Play key={screen.run.attempt.id} level={screen.run.level} attempt={screen.run.attempt} preview={screen.run.preview} ranked={screen.run.ranked} sound={sound.enabled} toggleSound={sound.toggle} map={() => map(screen.run.level.game, screen.run.level.chapter)} restart={() => void start(screen.run.level.pack === 'remix' ? remix(screen.run.level.game, randomSeed()) : screen.run.level)} finish={(stats, trace, showResults) => finish(screen.run, stats, trace, showResults)} />}
      {screen.type === 'results' && <Results level={screen.run.level} stats={screen.stats} reward={reward} next={next} replay={() => void start(screen.run.level.pack === 'remix' ? remix(screen.run.level.game, randomSeed()) : screen.run.level)} map={() => map(screen.run.level.game, screen.run.level.chapter)} retry={() => void verify(screen.run, screen.trace)} advance={() => { if (next) void start(next) }} />}
      <p role="status" className="sr-only">{notice}</p>
    </>}
  </div>
}
