import type { CSSProperties } from 'react'

type BrandLogoVariant = 'full' | 'icon' | 'mono'

type BrandLogoProps = {
  variant?: BrandLogoVariant
  className?: string
  size?: number
}

function PaperMark({ mono = false, size = 32 }: { mono?: boolean; size?: number }) {
  return <svg className="brand-logo-mark" width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" focusable="false">
    {mono ? <>
      <path d="M8 4.75h10l6 6v16.5H8z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
      <path d="M18 5v5.75h5.75M12.25 15h7.5M12.25 18.5h7.5M12.25 22h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </> : <>
      <path d="M8 4.75h10l6 6v16.5H8z" fill="#0F1E3A" />
      <path d="M18 4.75v6h6" fill="#B89A59" />
      <path d="M18 4.75v6h6" stroke="#B89A59" strokeWidth="1.25" strokeLinejoin="round" />
      <path d="M12.25 15h7.5M12.25 18.5h7.5M12.25 22h5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
    </>}
  </svg>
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
