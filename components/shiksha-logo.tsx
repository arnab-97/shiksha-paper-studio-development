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
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      {!monochrome && (
        <rect x=".5" y=".5" width="31" height="31" rx="8" fill="var(--shiksha-mark-ink)" stroke="var(--shiksha-mark-fold)" strokeOpacity=".42" />
      )}
      <path
        d="M24.5 7H13.25C9.8 7 7.5 9.35 7.5 12.2c0 2.35 1.4 3.6 4.15 4.6l7.2 2.65c.8.3 1.15.6 1.15 1.1 0 .6-.55.95-1.45.95H11.4L7.5 25h11.25c3.45 0 5.75-2.35 5.75-5.2 0-2.35-1.4-3.6-4.15-4.6l-7.2-2.65c-.8-.3-1.15-.6-1.15-1.1 0-.6.55-.95 1.45-.95h7.15L24.5 7Z"
        fill={monochrome ? 'currentColor' : 'var(--shiksha-mark-paper)'}
      />
      {!monochrome && (
        <path
          d="m19.2 14.78 1.15.42c2.75 1 4.15 2.25 4.15 4.6 0 2.85-2.3 5.2-5.75 5.2H7.5l3.9-3.5h7.15c.9 0 1.45-.35 1.45-.95 0-.5-.35-.8-1.15-1.1l-3.55-1.31 3.9-3.36Z"
          fill="var(--shiksha-mark-fold)"
        />
      )}
    </svg>
  )
}

export function ShikshaLogo({ variant = 'full', className = '', size = 34 }: ShikshaLogoProps) {
  return (
    <span className={`shiksha-logo shiksha-logo-${variant} ${className}`.trim()}>
      <ShikshaMark size={size} />
      {variant === 'full' && <span className="shiksha-logo-wordmark">shiksha<span className="shiksha-logo-domain">.studio</span></span>}
    </span>
  )
}
