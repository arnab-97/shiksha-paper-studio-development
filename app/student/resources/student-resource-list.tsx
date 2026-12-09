import { Download, FileText } from 'lucide-react'
import { isImageType } from '@/lib/shared-resources'

export type StudentSharedFile = { id: string; name: string; type: string; size: number; url: string | null }
export type StudentSharedResource = { id: string; title: string; description: string | null; created_at: string; files: StudentSharedFile[] }

function formatSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
}

export function StudentResourceList({ resources }: { resources: StudentSharedResource[] }) {
  if (!resources.length) {
    return (
      <div className="module-empty">
        <span className="empty-icon"><FileText size={20} /></span>
        <h3>Nothing shared yet</h3>
        <p>When your teacher shares notes or worksheets with you, they will appear here.</p>
      </div>
    )
  }

  return (
    <div className="grid gap-5">
      {resources.map(resource => (
        <article key={resource.id} className="rounded-lg border bg-card p-5 text-card-foreground">
          <header className="grid gap-1">
            <h2 className="text-lg font-semibold">{resource.title}</h2>
            {resource.description && <p className="text-sm text-muted-foreground">{resource.description}</p>}
            <time className="text-xs text-muted-foreground" dateTime={resource.created_at}>{formatDate(resource.created_at)}</time>
          </header>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {resource.files.map(file => (
              <li key={file.id} className="grid gap-2">
                {file.url && isImageType(file.type) ? (
                  <a href={file.url} target="_blank" rel="noopener noreferrer" download={file.name} className="block overflow-hidden rounded-md border">
                    <img src={file.url} alt={file.name} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  </a>
                ) : (
                  <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-md border bg-muted p-4 text-center">
                    <FileText size={28} aria-hidden="true" />
                    <span className="line-clamp-2 text-sm font-medium">{file.name}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate text-muted-foreground">{file.name} · {formatSize(file.size)}</span>
                  {file.url ? (
                    <a href={file.url} target="_blank" rel="noopener noreferrer" download={file.name} className="inline-flex shrink-0 items-center gap-1 font-medium underline-offset-4 hover:underline">
                      <Download size={14} aria-hidden="true" /> Open
                    </a>
                  ) : (
                    <span className="text-muted-foreground">Unavailable right now</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  )
}
