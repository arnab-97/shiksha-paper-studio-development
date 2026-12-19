import Image from 'next/image'
import { Snowflake, Sparkle } from 'lucide-react'

export function ChristmasDeskArt() {
  return (
    <div className="desk-christmas-art" aria-hidden="true">
      <Image src="/christmas-study-desk.webp" alt="" fill loading="eager" sizes="(max-width: 599px) 45vw, (max-width: 1100px) 40vw, 480px" />
      <div className="desk-christmas-flurries">
        <Snowflake size={15} />
        <Sparkle size={10} />
        <Snowflake size={12} />
        <Sparkle size={15} />
        <Snowflake size={17} />
      </div>
    </div>
  )
}
