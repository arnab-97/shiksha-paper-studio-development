import { ExternalLink, FileText } from 'lucide-react'
import { isImageType } from '@/lib/shared-resources'

export type StudentSharedFile = { id: string; name: string; type: string; size: number; url: string | null }
export type StudentSharedResource = { id: string; title: string; description: string | null; created_at: string; files: StudentSharedFile[] }

const FILE_TYPE_LABELS: Record<string, string> = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WEBP',
}

function fileTypeLabel(type: string) {
  return FILE_TYPE_LABELS[type] ?? 'FILE'
}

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
      <div className="portal-empty">
        <span className="portal-card-icon" aria-hidden="true"><FileText size={18} /></span>
        <h2>Nothing shared yet</h2>
        <p>When your teacher shares notes or worksheets with you, they will appear here.</p>
      </div>
    )
  }

  return (
    <div className="portal-resource-stack">
      {resources.map(resource => {
        const headingId = `resource-${resource.id}`
        return (
          <section key={resource.id} className="portal-resource" aria-labelledby={headingId}>
            <header className="portal-resource-head">
              <div>
                <h2 id={headingId}>{resource.title}</h2>
                {resource.description && <p>{resource.description}</p>}
              </div>
              <div className="portal-resource-meta">
                <span className="portal-chip">{resource.files.length} {resource.files.length === 1 ? 'file' : 'files'}</span>
                <time dateTime={resource.created_at}>{formatDate(resource.created_at)}</time>
              </div>
            </header>
            <ul className="portal-file-grid">
              {resource.files.map(file => {
                const label = fileTypeLabel(file.type)
                return (
                  <li key={file.id} className="portal-file">
                    <div className="portal-file-preview">
                      {file.url && isImageType(file.type) ? (
                        <img src={file.url} alt={file.name} loading="lazy" />
                      ) : (
                        <div className="portal-file-doc">
                          <FileText size={30} aria-hidden="true" />
                          <span>{label}</span>
                        </div>
                      )}
                    </div>
                    <div className="portal-file-info">
                      <p className="portal-file-name" title={file.name}>{file.name}</p>
                      <p className="portal-file-meta">{label} · {formatSize(file.size)}</p>
                    </div>
                    {file.url ? (
                      <div className="portal-file-actions">
                        <a className="portal-button portal-button-secondary" href={file.url} target="_blank" rel="noopener noreferrer">
                          <ExternalLink size={14} aria-hidden="true" /> Open file
                          <span className="sr-only">{file.name} (opens in a new tab)</span>
                        </a>
                      </div>
                    ) : (
                      <p className="portal-file-unavailable">Unavailable right now. Refresh the page to try again.</p>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
