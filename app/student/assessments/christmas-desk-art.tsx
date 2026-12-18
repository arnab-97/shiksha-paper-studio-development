import Image from 'next/image'
import { Snowflake, Sparkle } from 'lucide-react'
import { christmasSeasonLabel } from '../christmas-season'

export function ChristmasDeskArt() {
  return (
    <figure className="desk-art desk-christmas-art">
      <div className="desk-christmas-picture" aria-hidden="true">
        <Image src="/christmas-study-desk.webp" alt="" fill loading="eager" />
        <div className="desk-christmas-flurries">
          <Snowflake size={15} />
          <Sparkle size={10} />
          <Snowflake size={12} />
          <Sparkle size={15} />
          <Snowflake size={17} />
        </div>
      </div>
      <figcaption className="desk-christmas-caption">
        <span className="sr-only">Christmas season: </span>{christmasSeasonLabel}
      </figcaption>
    </figure>
  )
}
