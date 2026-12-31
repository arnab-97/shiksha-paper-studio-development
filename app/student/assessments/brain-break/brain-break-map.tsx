'use client'

import { ArrowLeft, ArrowRight, BookOpen, Brain, ChevronRight, Compass, Crown, Flame, Layers3, LockKeyhole, Map, RotateCcw, Sparkles, Star } from 'lucide-react'
import Image from 'next/image'
import { useId, useState, type KeyboardEvent } from 'react'
import { catalog } from '@/lib/brain-break/catalog'
import { canSkip, chapterClears, chapterOpen, levelStatus, type Progress } from '@/lib/brain-break/progress'
import { chapters, games, type Game, type Level } from '@/lib/brain-break/types'
import { BuddyIllustration } from '../../pip-mascot-art'

export const gameDetails = {
  riddle: { title: 'Riddle Room', description: 'Follow the clues, find the word.', icon: Brain },
  pattern: { title: 'Pattern Detective', description: 'Find the rule hiding in plain sight.', icon: Compass },
  memory: { title: 'Memory Match', description: 'Remember, flip, and make connections.', icon: Layers3 },
} as const

export function continueAt(game: Game, progress: Progress) {
  const core = catalog[game].filter(level => level.pack === 'core')
  const unlocked = core.filter(level => levelStatus(progress, level, false) === 'unlocked')
  return unlocked.find(level => !progress.levels[level.id]?.skipped && level.chapter === unlocked.at(-1)?.chapter) ?? unlocked.find(level => !progress.levels[level.id]?.skipped) ?? unlocked[0] ?? null
}

export function Stars({ count, reveal = false }: { count: number; reveal?: boolean }) {
  return <span className="bb-stars" data-reveal={reveal || undefined} role="img" aria-label={`${count} of 3 mastery stars`}>{[1, 2, 3].map(i => <Star key={i} size={reveal ? 35 : 12} fill={i <= count ? 'currentColor' : 'none'} data-earned={i <= count} aria-hidden="true" />)}</span>
}

export function PipNote({ text, mood, season = false, title = 'A study note' }: { text: string; mood?: 'hint' | 'correct' | 'clear'; season?: boolean; title?: string }) {
  return <aside className="bb-pip" data-mood={mood}><span className="bb-pip-art"><BuddyIllustration id="fox" newYear={season} peeking={mood === 'hint'} /></span><span><strong><BookOpen size={15} aria-hidden="true" /> {title}</strong><span>{text}</span></span></aside>
}

export function Hub({ progress, season, preview, canPreview, setPreview, open, start, storage }: { progress: Progress; season: boolean; preview: boolean; canPreview: boolean; setPreview(value: boolean): void; open(game: Game, chapter: number): void; start(level: Level): void; storage: boolean }) {
  return <>
    <header className="bb-hero">
      <div><span className="bb-kicker"><Compass size={15} aria-hidden="true" /> The puzzle atlas</span><h2 className="font-serif text-balance" tabIndex={-1} data-bb-heading>Give your brain<br /><em>a little room.</em></h2><p>Three ways to reset, explore, and find your next small win.</p></div>
      <Image src="/student/brain-break-atlas.webp" alt="" fill sizes="(max-width: 700px) 85vw, 875px" className="bb-hero-image" />
    </header>
    <section className="bb-worlds" aria-labelledby="bb-worlds-heading">
      <div className="bb-section-head"><h3 id="bb-worlds-heading" className="font-serif">Choose a game</h3><span>3 worlds <span aria-hidden="true">·</span> 150 core levels</span></div>
      <div className="bb-world-list">
        {games.map(game => {
          const { title, description, icon: Icon } = gameDetails[game]
          const next = continueAt(game, progress)
          const cleared = [1, 2, 3, 4, 5].reduce((sum, i) => sum + chapterClears(progress, game, i), 0)
          const stars = catalog[game].slice(0, 50).reduce((sum, level) => sum + (progress.levels[level.id]?.bestStars ?? 0), 0)
          const chapter = next?.chapter ?? 5
          return <article className="bb-world" key={game}>
            <div className="bb-world-top"><span className="bb-crest"><Icon size={22} aria-hidden="true" /></span><span><Flame size={15} aria-hidden="true" /> {progress.streaks[game]?.count ?? 0} streak</span></div>
            <div className="bb-world-title"><span className="bb-label">{chapters[chapter - 1]}</span><h4 className="font-serif">{title}</h4><p>{description}</p></div>
            <div className="bb-world-progress"><div><span>{cleared}/50 cleared</span><span><Star size={14} aria-hidden="true" /> {stars}/150</span></div><progress aria-label={`${title} progress`} max={50} value={cleared} /></div>
            <div className="bb-world-actions">{next && <button className="bb-primary" type="button" onClick={() => start(next)}>{cleared === 0 && next.number === 1 ? 'Start Level 1' : `Continue Level ${next.number}`} <ArrowRight size={16} aria-hidden="true" /></button>}<button type="button" onClick={() => open(game, chapter)} aria-label={`${title} level map`}><Map size={16} aria-hidden="true" /> Level map</button></div>
          </article>
        })}
      </div>
    </section>
    {(season || preview) && <section className="bb-season"><div><span className="bb-kicker"><Sparkles size={15} aria-hidden="true" /> Limited edition</span><h3 className="font-serif">New Year 2027</h3><p>Ten January puzzles in each world. {preview ? 'Preview play does not save or earn rewards.' : 'Available January 1–31, India time.'}</p></div><div className="bb-season-links">{games.map(game => <button type="button" key={game} onClick={() => open(game, 6)}>{gameDetails[game].title} <ChevronRight size={16} aria-hidden="true" /></button>)}</div></section>}
    <footer className="bb-footer"><span>{storage ? 'Mastery progress is saved on this device.' : 'Device storage is unavailable. Progress may not survive a reload.'}</span>{canPreview && <button type="button" aria-pressed={preview} onClick={() => setPreview(!preview)}>Dev Preview: {preview ? 'on' : 'off'}</button>}</footer>
  </>
}

export function LevelMap({ game, chapter, progress, season, preview, onChapter, onHub, onStart, onRemix, onSkip }: { game: Game; chapter: number; progress: Progress; season: boolean; preview: boolean; onChapter(chapter: number): void; onHub(): void; onStart(level: Level): void; onRemix(): void; onSkip(level: Level): void }) {
  const [filter, setFilter] = useState<'all' | 'unbeaten' | 'mastery'>('all')
  const labelId = useId()
  const current = continueAt(game, progress)
  const levels = catalog[game].filter(level => level.chapter === chapter)
  const active = chapterOpen(progress, game, chapter, season)
  const shown = levels.filter(level => filter === 'all' || (filter === 'unbeaten' ? !progress.levels[level.id]?.bestStars : progress.levels[level.id]?.bestStars !== 3))
  const chapterStars = levels.reduce((total, level) => total + (progress.levels[level.id]?.bestStars ?? 0), 0)
  const at = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']
    if (!keys.includes(event.key) || !(event.target instanceof HTMLButtonElement)) return
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([aria-disabled="true"])'))
    const index = buttons.indexOf(event.target)
    if (index === -1) return
    event.preventDefault()
    const offset = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : event.key === 'ArrowUp' ? -5 : 5
    buttons[event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : Math.min(buttons.length - 1, Math.max(0, index + offset))]?.focus()
  }
  return <div className="bb-map">
    <button type="button" className="bb-back" onClick={onHub}><ArrowLeft size={17} aria-hidden="true" /> All games</button>
    <header className="bb-map-head"><div><span className="bb-kicker"><Map size={15} aria-hidden="true" /> Level map</span><h2 className="font-serif" tabIndex={-1} data-bb-heading>{gameDetails[game].title}</h2></div><span className="bb-chapter-star"><Star size={17} aria-hidden="true" /> {chapterStars} / 30 chapter stars</span></header>
    <nav className="bb-tabs" aria-label="Chapters">{chapters.map((text, i) => (i < 5 || season || preview) && <button type="button" key={text} aria-current={i + 1 === chapter ? 'true' : undefined} onClick={() => onChapter(i + 1)}>{i < 5 ? `Ch. ${i + 1}` : 'New Year'} {!preview && !chapterOpen(progress, game, i + 1, season) ? <LockKeyhole size={13} aria-hidden="true" /> : <span>{chapterClears(progress, game, i + 1)}/10</span>}</button>)}</nav>
    <section className="bb-path-panel" aria-labelledby={labelId}>
      <div className="bb-section-head"><div><span className="bb-label">{chapter === 6 ? 'Seasonal pack' : `Chapter ${chapter}`}</span><h3 id={labelId} className="font-serif">{chapters[chapter - 1]}</h3></div><div className="bb-filters" aria-label="Filter levels">{(['all', 'unbeaten', 'mastery'] as const).map(option => <button type="button" key={option} aria-pressed={filter === option} onClick={() => setFilter(option)}>{option === 'all' ? 'All' : option === 'unbeaten' ? 'Unbeaten' : 'Needs 3 stars'}</button>)}</div></div>
      {!active && !preview && <p className="bb-subtle">Clear seven levels in the preceding chapter to open this path.</p>}
      {shown.length ? <div className="bb-path" onKeyDown={at}>
        {filter === 'all' && <svg className="bb-path-line" viewBox="0 0 500 220" preserveAspectRatio="none" aria-hidden="true"><path d="M50 54 Q105 105 150 54 T250 54 T350 54 T450 54 C501 54 501 166 450 166 Q400 123 350 166 T250 166 T150 166 T50 166" /></svg>}
        {shown.map((level, i) => {
          const status = levelStatus(progress, level, season)
          const stars = progress.levels[level.id]?.bestStars ?? 0
          const locked = !preview && status === 'locked'
          const step = (level.number - 1) % 10 + 1
          return <div className="bb-node" key={level.id} style={filter === 'all' ? { gridColumn: i < 5 ? i + 1 : 10 - i, gridRow: i < 5 ? 1 : 2 } : undefined}>
            <button type="button" className="bb-stone" aria-label={`${level.pack === 'ny2027' ? 'New Year ' : 'Level '}${level.number}: ${level.title}${level.boss ? ', milestone' : ''}, ${locked ? 'locked' : stars ? `${stars} stars` : 'ready'}`} aria-disabled={locked || undefined} aria-current={current?.id === level.id ? 'step' : undefined} data-cleared={stars > 0} data-boss={level.boss} onClick={() => { if (!locked) onStart(level) }}>
              {locked ? <LockKeyhole size={17} aria-hidden="true" /> : level.boss ? <Crown size={21} aria-hidden="true" /> : <span>{level.pack === 'ny2027' ? step : level.number}</span>}
              {current?.id === level.id && <span className="bb-stone-pip"><BuddyIllustration id="fox" /></span>}
            </button>
            <Stars count={stars} />
            {level.boss && <span className="bb-node-label">Boss</span>}
          </div>
        })}
      </div> : <p className="bb-subtle">No levels match this filter.</p>}
      <p className="bb-subtle">{chapterClears(progress, game, chapter)} of 10 cleared. {chapter < 5 ? 'Seven clears open the next chapter.' : chapter === 5 ? 'Replay levels to perfect your mastery.' : 'Seasonal mastery is separate from core stars.'}</p>
      {!preview && levels.filter(level => canSkip(progress, level, season)).slice(0, 1).map(level => <button type="button" key={level.id} onClick={() => onSkip(level)}>Skip Level {level.number} for now <ArrowRight size={16} aria-hidden="true" /></button>)}
    </section>
    <div className="bb-map-foot"><PipNote text="A skipped puzzle stays on your map. You can come back with fresh eyes whenever you like." season={chapter === 6} /><button type="button" disabled={!preview && chapterClears(progress, game, 1) < 7} onClick={onRemix}><RotateCcw size={17} aria-hidden="true" /> {game === 'pattern' ? 'Endless Sprint' : 'Play Remix'} {!preview && chapterClears(progress, game, 1) < 7 && <LockKeyhole size={15} aria-hidden="true" />}</button></div>
  </div>
}
