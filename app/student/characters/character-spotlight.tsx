import Link from 'next/link'
import { ArrowUpRight, Palette } from 'lucide-react'
import type { Character } from '@/lib/student-characters'
import { pickLine } from '@/lib/student-motivation'
import { CharacterSays } from '../character-says'
import { Character3D } from './character-3d'

export function CharacterSpotlight({ character }: { character: Character | null }) {
  const image = character ? `/api/student/characters/${character.id}?v=${encodeURIComponent(character.updated_at)}` : '/character-studio-cover.png'
  const href = character ? `/student/characters?character=${character.id}#colour-bench` : '/student/characters'
  return (
    <section className="character-spotlight" aria-labelledby="character-spotlight-title">
      <Character3D className="character-spotlight-art" src={image} unoptimized={!!character} />
      <div>
        <p className="studio-kicker"><Palette size={15} aria-hidden="true" /> CHARACTER STUDIO</p>
        <h2 id="character-spotlight-title" className="font-serif text-balance">{character?.title ?? 'A little room to create.'}</h2>
        <p>{character ? 'Pick up your colours whenever you like. Small steps make good things.' : 'Try a creative break: make a sketch, choose your colours and start your own gallery.'}</p>
        <CharacterSays line={pickLine('joke')} />
        <Link className="portal-button portal-button-secondary" href={href}>{character ? 'Open my character' : 'Explore Character Studio'}<ArrowUpRight size={17} aria-hidden="true" /></Link>
      </div>
    </section>
  )
}
