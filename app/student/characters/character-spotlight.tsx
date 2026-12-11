import Image from 'next/image'
import Link from 'next/link'
import { ArrowUpRight, Palette } from 'lucide-react'
import type { Character } from '@/lib/student-characters'

export function CharacterSpotlight({ character }: { character: Character | null }) {
  const image = character ? `/api/student/characters/${character.id}?v=${encodeURIComponent(character.updated_at)}` : '/character-studio-cover.png'
  const href = character ? `/student/characters?character=${character.id}#colour-bench` : '/student/characters'
  return (
    <section className="character-spotlight" aria-labelledby="character-spotlight-title">
      <Image src={image} alt="" width={150} height={150} unoptimized={!!character} />
      <div>
        <p className="studio-kicker"><Palette size={15} aria-hidden="true" /> CHARACTER STUDIO</p>
        <h2 id="character-spotlight-title" className="font-serif text-balance">{character?.title ?? 'A little room to create.'}</h2>
        <p>{character ? 'Pick up your colours whenever you like. Small steps make good things.' : 'Try a creative break: make a sketch, choose your colours and start your own gallery.'}</p>
        <Link className="portal-button portal-button-secondary" href={href}>{character ? 'Open my character' : 'Explore Character Studio'}<ArrowUpRight size={17} aria-hidden="true" /></Link>
      </div>
    </section>
  )
}
