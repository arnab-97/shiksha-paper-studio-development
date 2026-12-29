'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { Flip } from 'gsap/Flip'
import { useGSAP } from '@gsap/react'
import { ArrowRight, BookOpen, ExternalLink, FileText, Image as ImageIcon, Search, X, Zap } from 'lucide-react'
import { isImageType } from '@/lib/shared-resources'

gsap.registerPlugin(Flip, useGSAP)

export type StudentSharedFile = { id: string; name: string; type: string; size: number; url: string | null }
export type StudentSharedResource = { id: string; title: string; description: string | null; created_at: string; files: StudentSharedFile[] }

type ResourceFilter = 'all' | 'pdf' | 'images'
const FILE_TYPE_LABELS: Record<string, string> = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WEBP',
}
const FILTERS: { id: ResourceFilter; label: string }[] = [
  { id: 'all', label: 'All files' },
  { id: 'pdf', label: 'PDFs' },
  { id: 'images', label: 'Images' },
]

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

function matchesType(file: StudentSharedFile, filter: ResourceFilter) {
  if (filter === 'pdf') return file.type === 'application/pdf'
  if (filter === 'images') return isImageType(file.type)
  return true
}

export function StudentResourceList({ resources, initialQuery = '' }: { resources: StudentSharedResource[]; initialQuery?: string }) {
  const [filter, setFilter] = useState<ResourceFilter>('all')
  const [query, setQuery] = useState(initialQuery)
  const [preview, setPreview] = useState<StudentSharedFile | null>(null)
  const previewDialog = useRef<HTMLDialogElement>(null)
  const resourceBrowser = useRef<HTMLElement>(null)
  const { contextSafe } = useGSAP({ scope: resourceBrowser })
  useEffect(() => setQuery(initialQuery), [initialQuery])

  function updateWithFlip(update: () => void) {
    const cards = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? null : resourceBrowser.current?.querySelectorAll('.portal-resource, .portal-file')
    const state = cards?.length ? Flip.getState(cards) : null
    update()
    if (state) requestAnimationFrame(contextSafe(() => Flip.from(state, { duration: .28, ease: 'power3.out', absolute: false, scale: false, stagger: .012 })))
  }

  function openPreview(file: StudentSharedFile) {
    setPreview(file)
    previewDialog.current?.showModal()
  }
  const normalizedQuery = query.trim().toLocaleLowerCase()
  const visibleResources = useMemo(() => resources.map(resource => {
    const titleMatches = !normalizedQuery || `${resource.title} ${resource.description ?? ''}`.toLocaleLowerCase().includes(normalizedQuery)
    const files = resource.files.filter(file => {
      if (!matchesType(file, filter)) return false
      return titleMatches || !normalizedQuery || file.name.toLocaleLowerCase().includes(normalizedQuery)
    })
    return { ...resource, files }
  }).filter(resource => resource.files.length > 0), [resources, filter, normalizedQuery])

  if (!resources.length) {
    return <section className="resource-empty" aria-labelledby="resource-empty-heading">
      <div className="resource-empty-art"><Image src="/study-nook.png" alt="" width={250} height={250} priority /></div>
      <p className="resource-empty-kicker">Your quiet corner for class notes</p>
      <h2 id="resource-empty-heading">A little room for good ideas.</h2>
      <p className="resource-empty-copy">When your teacher shares notes, worksheets, or reference material, they&apos;ll be collected here for your next study session.</p>
      <nav className="resource-quick-links" aria-label="Continue studying">
        <Link href="/student/sprint"><Zap size={17} aria-hidden="true" /><span><strong>Take a Daily Sprint</strong><small>A fresh set of questions</small></span><ArrowRight size={15} aria-hidden="true" /></Link>
        <Link href="/student/storybooks"><BookOpen size={17} aria-hidden="true" /><span><strong>Open Storybook Studio</strong><small>Make a story of your own</small></span><ArrowRight size={15} aria-hidden="true" /></Link>
        <Link href="/student/results"><FileText size={17} aria-hidden="true" /><span><strong>Review past results</strong><small>See notes from your teacher</small></span><ArrowRight size={15} aria-hidden="true" /></Link>
      </nav>
    </section>
  }

  return <section ref={resourceBrowser} className="resource-browser" aria-label="Shared class resources">
    <div className="resource-toolbar">
      <div className="resource-filters" role="group" aria-label="Filter files by type">
        {FILTERS.map(option => <button key={option.id} type="button" aria-pressed={filter === option.id} onClick={() => updateWithFlip(() => setFilter(option.id))}>{option.label}</button>)}
      </div>
      <label className="resource-search">
        <span className="sr-only">Search resources and files</span>
        <Search size={17} aria-hidden="true" />
        <input type="search" value={query} onChange={event => updateWithFlip(() => setQuery(event.target.value))} placeholder="Search resources" />
      </label>
    </div>
    {visibleResources.length ? <div className="portal-resource-stack">
      {visibleResources.map(resource => {
        const headingId = `resource-${resource.id}`
        return <section key={resource.id} className="portal-resource" aria-labelledby={headingId}>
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
              return <li key={file.id} className="portal-file">
                <div className="portal-file-preview">
                  {file.url && isImageType(file.type)
                    ? <img src={file.url} alt="" loading="lazy" />
                    : <div className="portal-file-doc"><FileText size={25} aria-hidden="true" /><span>{label}</span></div>}
                  <span className="portal-file-type" aria-hidden="true">{isImageType(file.type) ? <ImageIcon size={13} /> : <FileText size={13} />}{label}</span>
                </div>
                <div className="portal-file-info">
                  <p className="portal-file-name" title={file.name}>{file.name}</p>
                  <p className="portal-file-meta">{label} · {formatSize(file.size)}</p>
                </div>
                {file.url
                  ? <div className="portal-file-actions"><button type="button" className="portal-button portal-button-secondary" onClick={() => openPreview(file)}>Preview<span className="sr-only"> {file.name}</span></button><a className="portal-button portal-button-secondary" href={file.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden="true" /> Open file <span className="sr-only">{file.name} (opens in a new tab)</span></a></div>
                  : <p className="portal-file-unavailable">Unavailable right now. Refresh the page to try again.</p>}
              </li>
            })}
          </ul>
        </section>
      })}
    </div> : <p className="resource-no-results" role="status">No shared files match this search or file type.</p>}
    <dialog ref={previewDialog} className="resource-preview-drawer" aria-labelledby="resource-preview-heading" data-lenis-prevent onClick={event => {
      if (event.target === event.currentTarget) event.currentTarget.close()
    }} onClose={() => setPreview(null)}>
      <header className="resource-preview-header"><div><p className="portal-eyebrow">Resource preview</p><h2 id="resource-preview-heading">{preview?.name ?? 'Preview'}</h2></div><button type="button" className="portal-button portal-button-secondary" onClick={() => previewDialog.current?.close()} aria-label="Close preview"><X size={18} aria-hidden="true" /></button></header>
      {preview?.url && (isImageType(preview.type)
        ? <img className="resource-preview-image" src={preview.url} alt={preview.name} />
        : preview.type === 'application/pdf'
          ? <iframe className="resource-preview-pdf" title={`PDF preview: ${preview.name}`} src={preview.url} loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts" />
          : <p className="resource-preview-unavailable">This file type opens in a new tab instead.</p>)}
    </dialog>
  </section>
}
