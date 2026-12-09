'use client'

import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { FileText, Image as ImageIcon, Share2, Trash2, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  MAX_SHARED_FILE_BYTES,
  MAX_SHARED_FILES,
  SHARED_FILE_ACCEPT,
  SHARED_RESOURCE_BUCKET,
  isSharedFileType,
} from '@/lib/shared-resources'

export type SharedResourceFile = {
  id: string
  file_name: string
  file_type: string
  file_size: number
  uploaded_at: string | null
  position: number
}

export type SharedResource = {
  id: string
  title: string
  description: string | null
  created_at: string
  shared_resource_files: SharedResourceFile[]
  shared_resource_recipients: { student_id: string }[]
}

type StudentOption = { id: string; full_name: string; student_id: string; class_level: number; section: string }
type CreateResponse = { resource: { id: string }; uploads: { path: string; token: string }[]; error?: string }
type ApiError = { error?: string }

function formatSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
}

function problemWithFile(file: File): string | null {
  if (!isSharedFileType(file.type)) return `${file.name} is not a PDF, JPG, PNG or WebP file.`
  if (file.size < 1 || file.size > MAX_SHARED_FILE_BYTES) return `${file.name} is larger than 25 MB.`
  return null
}

function sameFile(a: File, b: File) {
  return a.name === b.name && a.size === b.size
}

async function readError(response: Response, fallback: string) {
  const payload = (await response.json().catch(() => null)) as ApiError | null
  return payload?.error ?? fallback
}

export function SharedResourcesManager({ students, resources }: { students: StudentOption[]; resources: SharedResource[] }) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [recipientIds, setRecipientIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.target.files ?? [])
    event.target.value = ''
    const problem = picked.map(problemWithFile).find(Boolean)
    if (problem) {
      setError(problem)
      return
    }
    const merged = [...files]
    for (const file of picked) if (!merged.some(existing => sameFile(existing, file))) merged.push(file)
    if (merged.length > MAX_SHARED_FILES) {
      setError(`You can share up to ${MAX_SHARED_FILES} files at once.`)
      return
    }
    setError('')
    setFiles(merged)
  }

  function toggleRecipient(studentId: string) {
    setRecipientIds(current => current.includes(studentId) ? current.filter(id => id !== studentId) : [...current, studentId])
  }

  async function discardResource(resourceId: string) {
    await fetch(`/api/shared-resources/${resourceId}`, { method: 'DELETE' })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!recipientIds.length) return setError('Choose at least one student.')
    if (!files.length) return setError('Add at least one PDF or image.')

    setBusy(true)
    setProgress('Preparing upload…')
    let resourceId: string | null = null
    try {
      const response = await fetch('/api/shared-resources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          studentIds: recipientIds,
          files: files.map(file => ({ name: file.name, type: file.type, size: file.size })),
        }),
      })
      if (!response.ok) throw new Error(await readError(response, 'The resource could not be shared.'))
      const created = (await response.json()) as CreateResponse
      resourceId = created.resource.id

      const supabase = createClient()
      for (const [index, upload] of created.uploads.entries()) {
        const file = files[index]
        setProgress(`Uploading ${index + 1} of ${files.length}…`)
        const { error: uploadError } = await supabase.storage
          .from(SHARED_RESOURCE_BUCKET)
          .uploadToSignedUrl(upload.path, upload.token, file, { contentType: file.type })
        if (uploadError) throw new Error(`${file.name} could not be uploaded. Remove it and try again.`)
      }

      setProgress('Finishing up…')
      const completed = await fetch(`/api/shared-resources/${resourceId}/complete`, { method: 'POST' })
      if (!completed.ok) throw new Error(await readError(completed, 'Some files did not finish uploading.'))

      setTitle('')
      setDescription('')
      setFiles([])
      setRecipientIds([])
      setNotice('Resource shared with your selected students.')
      router.refresh()
    } catch (caught) {
      if (resourceId) await discardResource(resourceId)
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  async function handleDelete(resource: SharedResource) {
    if (!window.confirm(`Remove "${resource.title}" for all students it was shared with?`)) return
    setDeletingId(resource.id)
    setError('')
    try {
      const response = await fetch(`/api/shared-resources/${resource.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error(await readError(response, 'The resource could not be removed.'))
      router.refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The resource could not be removed.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="grid gap-6">
      <section className="module-card" aria-labelledby="share-resource-heading">
        <div className="section-heading">
          <div>
            <h2 id="share-resource-heading">Share a resource</h2>
            <p>Upload PDFs or images and choose the students who receive them.</p>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="grid gap-5">
          <div className="form-grid">
            <label className="form-field wide">
              Resource title
              <input required maxLength={160} value={title} onChange={event => setTitle(event.target.value)} placeholder="e.g. Chapter 4 revision notes" disabled={busy} />
            </label>
            <label className="form-field wide">
              Description <small>Optional</small>
              <textarea maxLength={1000} rows={3} value={description} onChange={event => setDescription(event.target.value)} placeholder="Instructions for students" disabled={busy} />
            </label>
          </div>

          <div className="grid gap-3">
            <label htmlFor="shared-resource-files" className="text-sm font-medium">
              Files <span className="text-muted-foreground">PDF, JPG, PNG or WebP · up to 25 MB each · {MAX_SHARED_FILES} files max</span>
            </label>
            <input
              id="shared-resource-files"
              type="file"
              multiple
              accept={SHARED_FILE_ACCEPT}
              onChange={addFiles}
              disabled={busy}
              className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-secondary-foreground"
            />
            {files.length > 0 && (
              <ul className="grid gap-2">
                {files.map((file, index) => (
                  <li key={`${file.name}-${file.size}`} className="flex items-center justify-between gap-3 rounded-md border p-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      {file.type === 'application/pdf' ? <FileText size={16} aria-hidden="true" /> : <ImageIcon size={16} aria-hidden="true" />}
                      <span className="truncate">{file.name}</span>
                      <span className="shrink-0 text-muted-foreground">{formatSize(file.size)}</span>
                    </span>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Remove ${file.name}`}
                      disabled={busy}
                      onClick={() => setFiles(current => current.filter((_, position) => position !== index))}
                    >
                      <X size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <fieldset className="grid gap-3">
            <legend className="flex w-full items-center justify-between text-sm font-medium">
              <span>Share with</span>
              <span className="text-muted-foreground">{recipientIds.length} selected</span>
            </legend>
            {students.length ? (
              <>
                <div className="flex gap-4">
                  <button type="button" className="text-button" onClick={() => setRecipientIds(students.map(student => student.id))} disabled={busy}>Select all</button>
                  <button type="button" className="text-button" onClick={() => setRecipientIds([])} disabled={busy}>Clear</button>
                </div>
                <div className="grid max-h-64 gap-2 overflow-y-auto rounded-md border p-3 sm:grid-cols-2">
                  {students.map(student => (
                    <label key={student.id} className="flex cursor-pointer items-center gap-3 rounded-md p-2 text-sm hover:bg-muted">
                      <input type="checkbox" checked={recipientIds.includes(student.id)} onChange={() => toggleRecipient(student.id)} disabled={busy} className="size-4" />
                      <span>
                        <strong className="font-medium">{student.full_name}</strong>
                        <small className="block text-muted-foreground">Class {student.class_level} · {student.section} · {student.student_id}</small>
                      </span>
                    </label>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Add students to your roster before sharing resources.</p>
            )}
          </fieldset>

          {error && <p className="form-error" role="alert">{error}</p>}
          {notice && <p className="student-edit-success" role="status">{notice}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground" aria-live="polite">{progress}</p>
            <button className="primary-button" type="submit" disabled={busy || !students.length}>
              {busy ? 'Sharing…' : 'Share resource'}
            </button>
          </div>
        </form>
      </section>

      <section className="module-card" aria-labelledby="shared-library-heading">
        <div className="section-heading">
          <div>
            <h2 id="shared-library-heading">Shared with students</h2>
            <p>{resources.length} {resources.length === 1 ? 'resource' : 'resources'} shared from your workspace</p>
          </div>
        </div>
        {resources.length ? (
          <div className="paper-table-wrap">
            <table className="paper-table">
              <thead>
                <tr>
                  <th>Resource</th>
                  <th>Files</th>
                  <th>Recipients</th>
                  <th>Shared</th>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {resources.map(resource => {
                  const ready = resource.shared_resource_files.filter(file => file.uploaded_at).length
                  const pending = resource.shared_resource_files.length - ready
                  return (
                    <tr key={resource.id}>
                      <td>
                        <div className="paper-name">
                          <span className="paper-file-icon"><Share2 size={16} aria-hidden="true" /></span>
                          <div>
                            <strong>{resource.title}</strong>
                            {resource.description && <small>{resource.description}</small>}
                          </div>
                        </div>
                      </td>
                      <td>
                        {ready} {ready === 1 ? 'file' : 'files'}
                        {pending > 0 && <small className="block text-muted-foreground">{pending} incomplete</small>}
                      </td>
                      <td>{resource.shared_resource_recipients.length}</td>
                      <td>{formatDate(resource.created_at)}</td>
                      <td>
                        <button className="text-button student-delete-button" type="button" onClick={() => handleDelete(resource)} disabled={deletingId === resource.id}>
                          <Trash2 size={14} aria-hidden="true" /> {deletingId === resource.id ? 'Removing…' : 'Remove'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="module-empty">
            <span className="empty-icon"><Share2 size={20} /></span>
            <h3>No resources shared yet</h3>
            <p>Upload a PDF or a set of images above and choose who should receive them.</p>
          </div>
        )}
      </section>
    </div>
  )
}
