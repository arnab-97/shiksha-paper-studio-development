import Image from 'next/image'

export function StudioMark({ className = 'brand-symbol' }: { className?: string }) {
  return <span className={className} aria-hidden="true"><Image src="/icon.svg" alt="" width={64} height={64} className="studio-mark-image" unoptimized /></span>
}
