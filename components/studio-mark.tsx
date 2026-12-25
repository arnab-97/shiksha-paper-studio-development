import type { CSSProperties } from 'react'
import { ShikshaMark } from './shiksha-logo'

type BrandLogoVariant = 'full' | 'icon' | 'mono'

type BrandLogoProps = {
  variant?: BrandLogoVariant
  className?: string
  size?: number
}

function PaperMark({ mono = false, size = 32 }: { mono?: boolean; size?: number }) {
  return <ShikshaMark className="brand-logo-mark" size={size} monochrome={mono} />
}

export function BrandLogo({ variant = 'full', className = '', size = 32 }: BrandLogoProps) {
  const mono = variant === 'mono'
  const style = { '--brand-mark-size': `${size}px` } as CSSProperties
  return <span className={`brand-logo brand-logo-${variant} ${className}`.trim()} style={style} aria-label="Shiksha Paper Studio">
    <PaperMark mono={mono} size={size} />
    {variant !== 'icon' && <span className="brand-logo-wordmark"><span className="brand-logo-title">Shiksha</span><span className="brand-logo-subtitle">PAPER STUDIO</span></span>}
  </span>
}

export function StudioMark({ className = 'brand-symbol' }: { className?: string }) {
  return <span className={className} aria-hidden="true"><PaperMark /></span>
}
