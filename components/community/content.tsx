import type { ReactNode } from 'react'
import type { Presentation, Role } from '@/lib/community/types'

export function imagePath(role: Role, revisionId: string) {
  return `/api/community/${role}/image?id=${encodeURIComponent(revisionId)}`
}

type Node = { type: string; text?: string; attrs?: { start?: number; level?: number }; marks?: { type: string }[]; content?: Node[] }

function renderNode(node: Node, key: number): ReactNode {
  if (node.type === 'hardBreak') return <br key={key} />
  if (node.type === 'text') {
    let content: ReactNode = node.text
    for (const mark of node.marks ?? []) {
      if (mark.type === 'bold') content = <strong>{content}</strong>
      if (mark.type === 'italic') content = <em>{content}</em>
      if (mark.type === 'underline') content = <u>{content}</u>
    }
    return <span key={key}>{content}</span>
  }
  const children = node.content?.map(renderNode)
  switch (node.type) {
    case 'paragraph': return <p key={key}>{children}</p>
    case 'heading': return <p key={key} className="font-semibold">{children}</p>
    case 'blockquote': return <blockquote key={key} className="border-s-2 border-border ps-3">{children}</blockquote>
    case 'listItem': return <li key={key}>{children}</li>
    case 'bulletList': return <ul key={key} className="list-disc ps-6">{children}</ul>
    case 'orderedList': return <ol key={key} start={node.attrs?.start} className="list-decimal ps-6">{children}</ol>
    default: return null
  }
}

export function CommunityContent({ item, role, compact }: { item: Presentation & { body: string | null }; role: Role; compact?: boolean }) {
  return <div className="flex min-w-0 flex-col gap-3">
    <div dir="auto" className={compact ? 'line-clamp-4 wrap-break-word leading-relaxed' : 'wrap-break-word leading-relaxed'}>
      {item.document ? item.document.content.map(renderNode) : <p className="whitespace-pre-wrap">{item.body ?? 'The retained text has expired.'}</p>}
    </div>
    {item.image && <figure className="flex min-w-0 flex-col gap-2 overflow-hidden rounded-xl border border-border bg-muted text-muted-foreground">
      {/* Access is checked per request; do not pass private images through a shared optimizer. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imagePath(role, item.image.revisionId)} alt={item.image.alt} loading="lazy" className="max-h-96 w-full object-contain" />
      <figcaption className="wrap-break-word px-3 pb-2 text-sm">{item.image.alt}</figcaption>
    </figure>}
  </div>
}
