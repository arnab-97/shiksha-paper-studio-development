import { useId } from 'react'

type ShikshaMarkProps = {
  size?: number
  className?: string
  monochrome?: boolean
}

type ShikshaLogoProps = {
  variant?: 'full' | 'iconOnly'
  className?: string
  size?: number
}

export function ShikshaMark({ size = 32, className = 'shiksha-logo-mark', monochrome = false }: ShikshaMarkProps) {
  const gradientId = `shiksha-gradient-${useId().replace(/:/g, '')}`
  const pageId = `shiksha-page-${useId().replace(/:/g, '')}`
  const glowId = `shiksha-glow-${useId().replace(/:/g, '')}`
  const color = monochrome ? 'currentColor' : `url(#${gradientId})`

  return <svg className={className} width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" focusable="false">
    {!monochrome && <defs>
      <linearGradient id={gradientId} x1="6" y1="8" x2="27" y2="23" gradientUnits="userSpaceOnUse">
        <stop stopColor="#F28B66" />
        <stop offset="1" stopColor="#F5C26B" />
      </linearGradient>
      <linearGradient id={pageId} x1="7" y1="10" x2="26" y2="25" gradientUnits="userSpaceOnUse">
        <stop stopColor="#F28B66" stopOpacity=".2" />
        <stop offset="1" stopColor="#F5C26B" stopOpacity=".1" />
      </linearGradient>
      <filter id={glowId} x="-70%" y="-70%" width="240%" height="240%" colorInterpolationFilters="sRGB">
        <feGaussianBlur stdDeviation="1.1" result="sparkGlow" />
        <feMerge><feMergeNode in="sparkGlow" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
    </defs>}
    <path d="M4.5 10.5c3.7-1.7 7.8-.8 11.5 1.7 3.7-2.5 7.8-3.4 11.5-1.7v13c-4.3-1.5-8.1-.8-11.5 2.1-3.4-2.9-7.2-3.6-11.5-2.1v-13Z" fill={monochrome ? 'currentColor' : `url(#${pageId})`} fillOpacity={monochrome ? '.08' : '1'} stroke={color} strokeWidth="1.25" strokeLinejoin="round" />
    <path d="M16 12.2v13.4" stroke={color} strokeOpacity={monochrome ? '.78' : '.68'} strokeWidth="1.15" strokeLinecap="round" />
    <path d="M7.2 13.8c2.9-2.1 6-1.4 8.8.5 2.9 2 5.5 3.2 8.8 1.1-2.5 4.5-5.6 5.2-8.8 3-3-2.1-5.9-1.8-8.8 1.1" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <path className="shiksha-logo-spark" d="M25.4 1.4c.6 3 1.6 4 4.6 4.6-3 .6-4 1.6-4.6 4.6-.6-3-1.6-4-4.6-4.6 3-.6 4-1.6 4.6-4.6Z" fill={color} filter={monochrome ? undefined : `url(#${glowId})`} />
  </svg>
}

export function ShikshaLogo({ variant = 'full', className = '', size = 32 }: ShikshaLogoProps) {
  return <span className={`shiksha-logo shiksha-logo-${variant} ${className}`.trim()}>
    <ShikshaMark size={size} />
    {variant === 'full' && <span className="shiksha-logo-wordmark"><span className="shiksha-logo-name">shiksha</span><span className="shiksha-logo-domain">.studio</span></span>}
  </span>
}
