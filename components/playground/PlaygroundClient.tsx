'use client'

import dynamic from 'next/dynamic'
import { Compass, Gamepad2, Keyboard, LockKeyhole, SlidersHorizontal } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { seatOption } from '@/lib/playground/seats'
import { emotes, loadStyle, saveStyle, styleFor, type Emote, type StylePrefs } from '@/lib/playground/style'
import { Maximize, Minimize } from 'lucide-react'
import { clearAt, gameDoor, stationAt, stations } from '@/lib/playground/collision'
import {
  demoProfile,
  LocalDemoPlaygroundProvider,
  SupabasePlaygroundProvider,
  type PlaygroundConnection,
} from '@/lib/playground/provider'
import { controls, renderRemotes, setWorld, usePlaygroundStore, worldFrame } from '@/lib/playground/store'
import {
  distance,
  emptySnapshot,
  genders,
  playerFromProfile,
  type Action,
  type Gate,
  type Profile,
} from '@/lib/playground/types'
import { PlaygroundLocked } from './PlaygroundLocked'
import { PlaygroundHUD, type Panel } from './PlaygroundHUD'
import { GameZoneModal } from './GameZoneModal'

export type LightingMode = 'Auto IST' | 'Morning' | 'Sunset' | 'Twilight'
type SceneOptions = { profile: Profile; fallback: React.ReactNode; lighting: LightingMode; crowd: boolean }

const Scene = dynamic(
  () =>
    import('./PlaygroundScene').then(async ({ default: Canvas, SceneBoundary }) => {
      function LazyScene({ profile, fallback, lighting, crowd }: SceneOptions) {
        const [supported] = useState(() => {
          const context = document.createElement('canvas').getContext('webgl2')
          context?.getExtension('WEBGL_lose_context')?.loseContext()
          return Boolean(context)
        })
        return (
          <SceneBoundary fallback={fallback}>
            {supported ? <Canvas lighting={lighting} crowd={crowd} profile={profile} fallback={null} /> : fallback}
          </SceneBoundary>
        )
      }
      return LazyScene
    }),
  {
    ssr: false,
    loading: () => (
      <div className="pg-loading">
        <Compass size={22} />
        <p>Opening the courtyard…</p>
      </div>
    ),
  }
)

function Fallback({ onEnable }: { onEnable: () => void }) {
  useEffect(onEnable, [onEnable])
  return (
    <div className="pg-loading pg-no-webgl">
      <Compass size={22} />
      <strong>Courtyard view</strong>
      <p>3D isn&apos;t available in this browser. You can still move, chat and play with the courtyard controls.</p>
    </div>
  )
}

function Session({
  profile,
  demo,
  locked,
  crowd,
}: {
  crowd: boolean
  profile: Profile
  demo: boolean
  locked: (gate?: Gate) => void
}) {
  const [lighting, setLighting] = useState<LightingMode>('Auto IST')
  const [panel, setPanel] = useState<Panel>(null),
    [message, notice] = useState(''),
    [invitedCode, setInvitedCode] = useState(''),
    [fallback, setFallback] = useState(false)
  const [connection, setConnection] = useState<PlaygroundConnection>(() =>
    demo ? { state: 'connected', transport: 'heartbeat' } : { state: 'connecting' }
  )
  const [style, setStyle] = useState<StylePrefs>(() => styleFor(profile.gender))
  const currentStyle = useRef(style)
  const changeStyle = useCallback(
    (next: StylePrefs) => {
      currentStyle.current = next
      setStyle(next)
      if (!saveStyle(profile.userId, next)) notice('Style updated for this session. Browser storage is unavailable.')
      const p = worldFrame.local
      if (p) {
        p.stylePrefs = next
        worldFrame.send?.(p)
      }
    },
    [profile.userId]
  )
  const lockedRef = useRef(locked)
  lockedRef.current = locked
  const myRequests = usePlaygroundStore(
    (s) => s.world.groups.find((group) => group.adminId === profile.userId)?.requests.length ?? 0
  )
  const invitation = usePlaygroundStore((s) =>
    s.world.matches.find((match) => match.invited === profile.userId && match.status === 'waiting')
  )
  const [provider] = useState(() => (demo ? new LocalDemoPlaygroundProvider(profile) : new SupabasePlaygroundProvider()))
  const initialProfile = useRef(profile)
  const enableFallback = useCallback(() => {
    setFallback(true)
  }, [])
  const connected = connection.state === 'connected'
  const liveProfile =
    usePlaygroundStore((s) => s.world.players.find((player) => player.userId === profile.userId)) ?? profile
  useEffect(() => {
    const saved = loadStyle(profile.userId, liveProfile.gender)
    currentStyle.current = saved
    setStyle(saved)
    if (worldFrame.local) worldFrame.local.stylePrefs = saved
  }, [profile.userId, liveProfile.gender])
  useEffect(() => {
    worldFrame.local = { ...playerFromProfile(initialProfile.current), stylePrefs: currentStyle.current }
    worldFrame.send = (player) => provider.move(player)
    let firstSnapshot = true
    const disconnect = provider.connect(
      (world) => {
        if (!worldFrame.local) return
        const mine = world.players.find((player) => player.userId === profile.userId)
        if (mine) {
          const local = worldFrame.local
          const seatChanged = (local.seatId ?? null) !== (mine.seatId ?? null) || local.seatedGroupId !== mine.seatedGroupId
          if (!firstSnapshot && local.seatId && !mine.seatId && world.players.some((p) => p.seatId === local.seatId))
            notice('That seat was just taken!')
          if (firstSnapshot || seatChanged) {
            Object.assign(local, mine, {
              position: [...mine.position],
              seatId: mine.seatId ?? null,
              claimedAt: mine.claimedAt,
              emote: null,
            })
          }
          const { gender, petType, petNickname, displayName, level, seatVersion } = mine
          Object.assign(local, {
            gender,
            petType,
            petNickname,
            displayName,
            level,
            seatVersion,
            stylePrefs: currentStyle.current,
          })
          if (firstSnapshot || seatChanged) usePlaygroundStore.setState({ zone: local.zone ?? 'courtyard' })
          if (seatChanged) worldFrame.send?.(local)
          firstSnapshot = false
        }
        setWorld(world, profile.userId)
      },
      (gate) => lockedRef.current(gate),
      (next) =>
        setConnection((current) => {
          if (current.state === 'connected' && next.state === 'connected' && current.transport === next.transport)
            return current
          if (current.state === 'error' && next.state === 'error' && current.message === next.message) return current
          return next
        })
    )
    return () => {
      disconnect()
      worldFrame.local = null
      worldFrame.send = null
      setWorld(emptySnapshot)
      usePlaygroundStore.setState({ nearby: 0, prompt: '', marker: null })
    }
  }, [provider, profile.userId])
  useEffect(() => {
    controls.blocked = panel === 'games' || !connected
    return () => {
      controls.blocked = false
    }
  }, [panel, connected])
  useEffect(() => {
    if (!myRequests) return
    notice(`${myRequests} ${myRequests === 1 ? 'classmate wants' : 'classmates want'} to join your table.`)
  }, [myRequests])
  useEffect(() => {
    if (invitation) notice('A friend invited you to a game. Open Friends to join.')
  }, [invitation?.id])
  useEffect(() => {
    if (connection.state === 'error') notice(connection.message)
  }, [connection])
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => notice(''), 4800)
    return () => window.clearTimeout(timer)
  }, [message])
  const act = useCallback(
    async (action: Action, success?: string) => {
      if (!connected) {
        notice(connection.state === 'error' ? connection.message : 'The courtyard is still connecting.')
        return false
      }
      notice('')
      try {
        await provider.action(action)
        if (success) notice(success)
        return true
      } catch (error) {
        if (process.env.NODE_ENV === 'development') console.debug('[playground/action]', action.kind, error)
        notice(error instanceof Error ? error.message : 'The courtyard action failed.')
        return false
      }
    },
    [provider, connected, connection]
  )
  const emote = useCallback(
    (value: Emote) => {
      const p = worldFrame.local
      if (!p || !connected || panel === 'games') return
      p.emote = value
      p.emoteAt = Date.now()
      worldFrame.send?.(p)
    },
    [connected, panel]
  )
  const standing = useRef(false)
  const stand = useCallback(() => {
    if (standing.current || !worldFrame.local?.seatId) return
    standing.current = true
    void act({ kind: 'standUp' }).finally(() => {
      standing.current = false
    })
  }, [act])
  const [cabinet, setCabinet] = useState(-2),
    [fade, setFade] = useState(false)
  const zone = usePlaygroundStore((s) => s.zone)
  useEffect(() => {
    if (!fallback) return
    let frame: number, last = performance.now()
    const step = (now: number) => {
      renderRemotes((now - last) / 1000)
      last = now
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [fallback])
  useEffect(() => {
    const p = worldFrame.local
    if (!p || p.seatId || panel !== 'games') return
    p.animState = 'interact'
    worldFrame.send?.(p)
    return () => {
      if (p.animState === 'interact') {
        p.animState = 'idle'
        worldFrame.send?.(p)
      }
    }
  }, [panel])
  const travel = useCallback(() => {
    if (!connected || fade) return
    setPanel(null)
    if (worldFrame.local?.seatId) {
      notice('Leave your seat first.')
      return
    }
    setFade(true)
  }, [connected, fade])
  useEffect(() => {
    if (!fade) return
    controls.blocked = true
    const timer = setTimeout(() => {
      const p = worldFrame.local
      if (!p || p.seatId) return
      const enter = p.zone !== 'game_zone'
      p.zone = enter ? 'game_zone' : 'courtyard'
      p.position = enter ? [0, 0, 9] : [...gameDoor]
      p.animState = 'idle'
      p.rotationY = enter ? Math.PI : 0
      usePlaygroundStore.setState({ zone: p.zone, prompt: '', marker: null })
      worldFrame.send?.(p)
    }, 175)
    const done = setTimeout(() => setFade(false), 360)
    return () => {
      clearTimeout(timer)
      clearTimeout(done)
      controls.blocked = false
    }
  }, [fade])
  const interact = useCallback(() => {
    const player = worldFrame.local
    if (!player || !connected) return
    if (player.seatId) {
      stand()
      return
    }
    const inside = player.zone === 'game_zone'
    if (distance(player.position, inside ? [0, 0, 12.7] : gameDoor) <= 3) {
      travel()
      return
    }
    const index = inside ? stationAt(player.position) : -1
    if (index >= 0) {
      setCabinet(index)
      setInvitedCode('')
      setPanel('games')
      return
    }
    const option = seatOption(player, usePlaygroundStore.getState().world.groups, worldFrame.seats)
    if (option?.request) {
      void act({ kind: 'requestGroup', groupId: option.request.id }, 'Join request sent to the host.')
      return
    }
    if (option?.seat) {
      void act({ kind: 'takeSeat', seatId: option.seat.seatId, claimedAt: Date.now() })
      return
    }
    if (option) {
      notice(option.label)
      return
    }
    const peer = [...worldFrame.remotes.values()].find(
      (person) => (person.zone ?? 'courtyard') === zone && distance(player.position, person.position) < 3
    )
    if (peer) {
      emote('Wave')
      notice('You waved to ' + peer.displayName.split(' ')[0] + '.')
    }
  }, [act, connected, emote, stand, travel, zone])
  const jump = useCallback(() => {
    if (worldFrame.local?.seatId) stand()
    else if (connected) controls.jump = true
  }, [connected, stand])
  useEffect(() => {
    const tick = window.setInterval(() => {
      const p = worldFrame.local
      if (!p) return
      const moving =
        Math.hypot(controls.x, controls.z) > 0.1 ||
        ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].some((k) => controls.keys.has(k))
      if (p.seatId && moving && !controls.blocked && !controls.chatFocus) stand()
      if (p.emote && Date.now() - (p.emoteAt ?? 0) > 3500) {
        p.emote = null
        worldFrame.send?.(p)
      }
      const store = usePlaygroundStore.getState()
      const peers = [...worldFrame.remotes.values()].filter((peer) => (peer.zone ?? 'courtyard') === store.zone)
      const inside = store.zone === 'game_zone',
        index = inside ? stationAt(p.position) : -1
      const nearby = peers.filter((peer) => distance(peer.position, p.position) <= 8).length
      const option = seatOption(p, store.world.groups, worldFrame.seats)
      const peer = peers.find((peer) => distance(peer.position, p.position) < 3)
      const prompt =
        distance(p.position, inside ? [0, 0, 12.7] : gameDoor) <= 3 && !p.seatId
          ? inside
            ? 'Exit to Courtyard'
            : 'Enter Game Zone'
          : index >= 0
            ? index === 7
              ? 'View trophies'
              : 'Play ' + stations[index][0]
            : (option?.label ?? (peer ? 'Wave to ' + peer.displayName.split(' ')[0] : ''))
      if (nearby !== store.nearby || prompt !== store.prompt) usePlaygroundStore.setState({ nearby, prompt })
    }, 100)
    return () => window.clearInterval(tick)
  }, [stand])
  const step = useCallback(
    (dx: number, dz: number) => {
      const player = worldFrame.local
      if (!player || !connected || panel === 'games') return
      if (player.seatId) {
        stand()
        return
      }
      player.emote = null
      const groups = usePlaygroundStore.getState().world.groups
      const x = player.position[0] + dx,
        z = player.position[2] + dz
      if (!clearAt(x, z, groups, player.zone)) return
      player.position = [x, 0, z]
      player.rotationY = Math.atan2(dx, dz)
      player.animState = 'walk'
      worldFrame.send?.(player)
    },
    [connected, panel, stand]
  )
  useEffect(() => {
    const movement = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', ' '])
    const down = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && panel && panel !== 'games' && !event.isComposing) {
        setPanel(null)
        return
      }
      if (
        event.isComposing ||
        event.keyCode === 229 ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        panel === 'games' ||
        (event.target instanceof Element &&
          (event.target.closest('input, textarea, select, a, [contenteditable], summary') ||
            (event.target.closest('button') && (!event.target.closest('.pg-stage') || [' ', 'Enter'].includes(event.key)))))
      )
        return
      const key = event.key.toLowerCase()
      if (movement.has(key) || key === 'e' || key === 'enter') event.preventDefault()
      if (/^[1-6]$/.test(key) && !event.repeat) {
        event.preventDefault()
        emote(emotes[Number(key) - 1])
        return
      }
      if (!event.repeat && ['c', 'g', 'f'].includes(key)) {
        const next = key === 'c' ? 'chat' : key === 'g' ? 'groups' : 'friends'
        setPanel(next === panel ? null : next)
        return
      }
      if (key === 'enter' && !event.repeat) {
        setPanel('chat')
        return
      }
      if (movement.has(key) && key !== ' ' && key !== 'shift' && worldFrame.local?.seatId) stand()
      if (key === 'e' && !event.repeat) {
        interact()
        return
      }
      if (fallback && movement.has(key)) {
        if (['w', 'arrowup'].includes(key)) step(0, -1)
        if (['a', 'arrowleft'].includes(key)) step(-1, 0)
        if (['s', 'arrowdown'].includes(key)) step(0, 1)
        if (['d', 'arrowright'].includes(key)) step(1, 0)
      }
      if (key === ' ' && !event.repeat) jump()
      if (movement.has(key)) controls.keys.add(key)
    }
    const up = (event: KeyboardEvent) => controls.keys.delete(event.key.toLowerCase())
    const clear = () => {
      controls.keys.clear()
      controls.jump = controls.run = false
      controls.x = controls.z = 0
    }
    const fallbackStep = (event: Event) => {
      const [x, z] = (event as CustomEvent<[number, number]>).detail
      step(x, z)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    window.addEventListener('pg-step', fallbackStep)
    return () => {
      clear()
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
      window.removeEventListener('pg-step', fallbackStep)
    }
  }, [emote, fallback, interact, jump, panel, stand, step])
  return (
    <>
      <div
        className="pg-stage"
        data-fallback={fallback || undefined}
        aria-label={zone === 'game_zone' ? '3D Game Zone' : '3D Playground courtyard'}
      >
        <Scene
          lighting={lighting}
          crowd={crowd}
          profile={{ ...liveProfile, stylePrefs: style }}
          fallback={<Fallback onEnable={enableFallback} />}
        />
        {fade && <div className="pg-iris" />}
        <PlaygroundHUD
          stylePrefs={style}
          changeStyle={changeStyle}
          emote={emote}
          lighting={lighting}
          setLighting={setLighting}
          profile={liveProfile}
          panel={panel}
          setPanel={(value) => {
            if (value === 'games') setCabinet(-2)
            setInvitedCode('')
            setPanel(value)
          }}
          action={act}
          interact={interact}
          jump={jump}
          join={(code) => {
            if (code === 'inside') {
              travel()
              return
            }
            setCabinet(-1)
            setInvitedCode(code)
            setPanel('games')
          }}
          fallback={fallback}
          connection={connection}
          retry={() => {
            if (provider instanceof SupabasePlaygroundProvider) provider.refreshProfile()
          }}
          demo={demo}
        />
        {message && panel !== 'games' && (
          <p className="pg-toast" role="status">
            {message}
          </p>
        )}
      </div>
      <div className="pg-stage-foot">
        <span>
          <Keyboard size={15} aria-hidden="true" /> <kbd>WASD</kbd> Move <b aria-hidden="true">·</b> <kbd>Shift</kbd> Run{' '}
          <b aria-hidden="true">·</b> <kbd>Space</kbd> Jump <b aria-hidden="true">·</b> <kbd>E</kbd> Interact
        </span>
        <span className="pg-stage-access">
          <i className="pg-live-dot" aria-hidden="true" /> {demo ? 'Demo classmates' : 'Classmates only'}
        </span>
      </div>
      <GameZoneModal
        open={panel === 'games'}
        close={() => {
          setPanel(null)
          setInvitedCode('')
        }}
        me={profile.userId}
        cabinet={cabinet}
        travel={travel}
        inside={zone === 'game_zone'}
        invitedCode={invitedCode}
        notify={notice}
      />
    </>
  )
}

export function PlaygroundClient({
  profile,
  initialGate,
  demo,
}: {
  profile: Profile | null
  initialGate: Gate | null
  demo: boolean
}) {
  const router = useRouter(),
    [revoked, setRevoked] = useState<{ checkedAt?: string; gate: Gate | null } | null>(null)
  const [focusMode, setFocusMode] = useState(false)
  const [crowd, setCrowd] = useState(false)
  const [exam, setExam] = useState(false),
    [closed, setClosed] = useState(false),
    [sprint, setSprint] = useState(true)
  const [gender, setGender] = useState(demoProfile.gender)
  const sampleProfile = useMemo(() => ({ ...demoProfile, gender }), [gender])
  const [checkTime, setCheckTime] = useState('')
  const demoGate: Gate = {
    active: true,
    allowed: !exam && sprint,
    sprintComplete: sprint,
    checkedAt: '',
    exams: exam ? [{ id: 'demo-exam', title: 'Class 7 Science · Unit assessment', endsAt: checkTime || null }] : [],
  }
  const gate = demo ? demoGate : revoked && revoked.checkedAt === initialGate?.checkedAt ? revoked.gate : initialGate
  const chosen = demo ? sampleProfile : profile
  const checkedAt = initialGate?.checkedAt
  const locked = useCallback(
    (value?: Gate) => {
      setRevoked({ checkedAt, gate: value ?? null })
      router.refresh()
    },
    [checkedAt, router]
  )
  const retry = () => router.refresh()
  return (
    <>
      <div className="pg-toolbar" data-focus={focusMode || undefined}>
        <span className="pg-mode">
          <Gamepad2 size={16} /> {demo ? 'DEMO CAMPUS' : 'CLASS CAMPUS'}
        </span>
        <span className="pg-access" data-open={gate?.allowed || undefined}>
          {gate?.allowed ? <i className="pg-live-dot" /> : <LockKeyhole size={14} />}
          {gate?.allowed ? 'Courtyard open' : gate ? 'Access locked' : 'Access check failed'}
        </span>
        {gate?.allowed && (
          <button
            className="pg-icon pg-focus"
            title="Fullscreen Focus"
            aria-label="Fullscreen Focus"
            aria-pressed={focusMode}
            onClick={() => setFocusMode(!focusMode)}
          >
            {focusMode ? <Minimize size={16} /> : <Maximize size={16} />}
          </button>
        )}
        {process.env.NODE_ENV === 'development' && (
          <label className="pg-crowd">
            <input type="checkbox" checked={crowd} onChange={(e) => setCrowd(e.target.checked)} /> Spawn 20 Crowd Preview
          </label>
        )}
        {demo && (
          <details className="pg-preview">
            <summary>
              <SlidersHorizontal size={15} /> Dev Preview Controls
            </summary>
            <div className="pg-preview-menu">
              <label>
                <input
                  type="checkbox"
                  checked={exam}
                  onChange={(event) => {
                    setCheckTime(new Date(Date.now() + 23 * 60_000).toISOString())
                    setExam(event.target.checked)
                  }}
                />{' '}
                Live pending exam
              </label>
              <label>
                <input type="checkbox" checked={closed} onChange={(event) => setClosed(event.target.checked)} /> Closed /
                missed exam
              </label>
              {closed && <small>Closed · Mathematics unit assessment. Doesn&apos;t affect access.</small>}
              <label>
                <input type="checkbox" checked={sprint} onChange={(event) => setSprint(event.target.checked)} /> Daily Sprint
                complete
              </label>
              <label className="pg-field">
                Demo avatar only
                <select value={gender} onChange={(event) => setGender(event.target.value as Profile['gender'])}>
                  {genders.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </details>
        )}
      </div>
      {gate?.allowed && chosen ? (
        <Session key={demo ? chosen.gender : chosen.userId} crowd={crowd} profile={chosen} demo={demo} locked={locked} />
      ) : (
        <PlaygroundLocked gate={gate} retry={retry} demo={demo} />
      )}
    </>
  )
}
