'use client'

import Link from 'next/link'
import { ArrowUpRight, ChevronRight, Moon, PanelLeft, Search, Star, Sun, X, Zap } from 'lucide-react'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import useSWR from 'swr'

export const studioThemeCookie = 'student-studio-theme'
export type StudioTheme = 'obsidian' | 'paper'

type Metrics = { xp: number; stars: number; level: number; levelXp: number }
export const studioRewardsKey = (studentId: string) => ['/api/student/rewards', studentId] as const
const format = new Intl.NumberFormat('en-IN')
const StudioContext = createContext({ theme: 'obsidian' as StudioTheme, collapsed: false, toggleTheme: () => {}, toggleRail: () => {} })

export function StudioSurface({ initialTheme, children }: { initialTheme: StudioTheme; children: ReactNode }) {
  const [theme, setTheme] = useState(initialTheme)
  const [collapsed, setCollapsed] = useState(false)
  function toggleTheme() {
    const next = theme === 'obsidian' ? 'paper' : 'obsidian'
    setTheme(next)
    document.cookie = `${studioThemeCookie}=${next}; Path=/student; Max-Age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`
  }
  return <StudioContext.Provider value={{ theme, collapsed, toggleTheme, toggleRail: () => setCollapsed(value => !value) }}>
    <div className="student-surface font-sans" data-studio-theme={theme} data-rail-collapsed={collapsed}>{children}</div>
  </StudioContext.Provider>
}

export function StudioThemeToggle() {
  const { theme, toggleTheme } = useContext(StudioContext)
  return <button className="field-signout studio-theme-toggle" type="button" onClick={toggleTheme} aria-label="Warm Paper theme" aria-pressed={theme === 'paper'} title={theme === 'paper' ? 'Switch to Obsidian Studio' : 'Switch to Warm Paper'}>
    {theme === 'paper' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
    <span>{theme === 'paper' ? 'Warm Paper' : 'Obsidian Studio'}</span><i aria-hidden="true" />
  </button>
}

export function StudioRailToggle() {
  const { collapsed, toggleRail } = useContext(StudioContext)
  return <button className="studio-icon-button studio-rail-toggle" type="button" onClick={toggleRail} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} aria-controls="studio-side-nav" title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}><PanelLeft size={18} aria-hidden="true" /></button>
}

async function loadMetrics(url: string): Promise<{ profile: Metrics }> {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Progress unavailable')
  return response.json()
}

function useMetrics(studentId?: string, initial?: Metrics) {
  const { data } = useSWR(studentId ? studioRewardsKey(studentId) : null, ([url]) => loadMetrics(url), { fallbackData: initial ? { profile: initial } : undefined, shouldRetryOnError: false, dedupingInterval: 15_000 })
  return data?.profile
}

export function StudioProfileMeta({ studentId, initial, classLabel }: { studentId?: string; initial?: Metrics; classLabel?: string }) {
  const profile = useMetrics(studentId, initial)
  return <><small>{[classLabel, profile ? `Level ${profile.level}` : null].filter(Boolean).join(' · ') || 'My profile'}</small>
    {profile && <progress className="studio-profile-progress" value={profile.levelXp} max={100} aria-label="XP toward next level" />}</>
}

type Destination = { label: string; href: string; group: string }

export function StudioUtility({ section, date, destinations, studentId, initial, children }: { section: string; date: string; destinations: Destination[]; studentId?: string; initial?: Metrics; children: ReactNode }) {
  const metrics = useMetrics(studentId, initial)
  const search = useRef<HTMLDialogElement>(null)
  const launch = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const matching = destinations.filter(item => `${item.label} ${item.group}`.toLowerCase().includes(query.trim().toLowerCase()))
  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k' || event.altKey || event.isComposing || document.querySelector('dialog[open]')) return
      event.preventDefault()
      launch.current?.click()
    }
    window.addEventListener('keydown', onShortcut)
    return () => window.removeEventListener('keydown', onShortcut)
  }, [])
  return <div className="studio-utility">
    <div className="studio-utility-inner">
      <div className="studio-breadcrumb"><span>Studio</span><ChevronRight size={15} aria-hidden="true" /><strong>{section}</strong></div>
      <div className="studio-utility-actions">
        <span className="studio-date">{date}</span>
        <button ref={launch} className="studio-search-trigger" type="button" aria-label="Search the student portal" aria-haspopup="dialog" aria-keyshortcuts="Meta+K Control+K" onClick={() => { setQuery(''); search.current?.showModal(); input.current?.focus() }}><Search size={17} aria-hidden="true" /><span>Quick search</span><kbd>Ctrl K</kbd></button>
        <Link href="/student/profile" className="studio-balance" aria-label={metrics ? `${metrics.xp} XP and ${metrics.stars} stars — My profile` : 'My XP and stars'}>
          <span><Zap size={15} aria-hidden="true" />{metrics ? format.format(metrics.xp) : '–'}<b>XP</b></span>
          <span><Star size={15} aria-hidden="true" />{metrics ? format.format(metrics.stars) : '–'}</span>
        </Link>
        {children}
      </div>
    </div>
    <dialog ref={search} className="studio-search-dialog" aria-labelledby="studio-search-heading" onClose={() => launch.current?.focus({ preventScroll: true })} onClick={event => { if (event.target === event.currentTarget) search.current?.close() }}>
      <div className="studio-search-panel">
        <header><h2 id="studio-search-heading">Find your next stop</h2><button className="studio-icon-button" type="button" onClick={() => search.current?.close()} aria-label="Close search"><X size={19} aria-hidden="true" /></button></header>
        <label className="studio-search-field"><Search size={18} aria-hidden="true" /><span className="sr-only">Find a page or tool</span><input ref={input} value={query} onChange={event => setQuery(event.target.value)} placeholder="Find a page or tool…" /></label>
        {matching.length ? <ul>{matching.map(item => <li key={item.href}><Link href={item.href} onClick={() => search.current?.close()}><span>{item.label}</span><small>{item.group}</small><ArrowUpRight size={16} aria-hidden="true" /></Link></li>)}</ul> : <p role="status">No matching pages. Try “resources” or “typing”.</p>}
      </div>
    </dialog>
  </div>
}
