import type { ReactNode } from 'react'
import type { StoryPage, StorySnapshot } from '@/lib/storybook-schema'

export function StoryPageLayout({ page, number, typography = 'classic', source, plain, editing, illustration, children }: {
  page: StoryPage; number: number; typography?: StorySnapshot['typography']; source?: string; plain?: boolean; editing?: boolean; illustration?: ReactNode; children: ReactNode
}) {
  return <article className={`story-paper ${editing ? 'story-writer-paper' : ''}`} data-typography={plain ? 'easy' : typography} aria-label={`Page ${number}`}>
    {editing && <span className="story-page-label">PAGE {String(number).padStart(2, '0')}</span>}
    <div className="story-page-frame">
      <div className="story-page-content" data-placement={!plain && source && page.art ? page.placement ?? 'top' : 'top'}>
        {!plain && (illustration ?? (page.art && source && <img key={source} className="story-page-art" src={source} alt={page.art.alt} decoding="async" />))}
        <div className="story-page-copy">{plain && page.art && <p className="story-muted">Illustration: {page.art.alt}</p>}{children}</div>
      </div>
    </div>
    <footer className="story-page-number" aria-hidden="true">{number}</footer>
  </article>
}
