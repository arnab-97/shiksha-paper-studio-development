'use client'

import { useState, type ChangeEvent } from 'react'
import { FileText, Upload, X } from 'lucide-react'
import { teachingMaterialAccept, teachingMaterialBytes, teachingMaterialCount, teachingMaterialTypes } from '@/lib/teaching-material'

export type ExtractedMaterial = { id: string; name: string; text: string; truncated: boolean }

export function MaterialFiles({ files, onChange, onBusy, disabled, onUse }: {
  files: ExtractedMaterial[]
  onChange: (files: ExtractedMaterial[]) => void
  onBusy: (busy: boolean) => void
  disabled?: boolean
  onUse?: (file: ExtractedMaterial) => void
}) {
  const [current, setCurrent] = useState('')
  const [issues, setIssues] = useState<string[]>([])

  async function extract(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ''
    if (!selected.length || current || disabled) return
    const remaining = teachingMaterialCount - files.length
    if (selected.length > remaining) {
      setIssues([`You can add up to ${teachingMaterialCount} files at a time. Remove a file or choose fewer files.`])
      return
    }
    setIssues([])
    setCurrent(selected[0].name)
    onBusy(true)
    const next = [...files]
    const errors: string[] = []
    try {
      for (const file of selected) {
        setCurrent(file.name)
        if (!teachingMaterialTypes.some(type => type === file.type) || file.size > teachingMaterialBytes) {
          errors.push(`${file.name}: choose a PDF, JPG, PNG or WebP under 4 MB.`)
          continue
        }
        try {
          const response = await fetch('/api/educator/teaching-material', { method: 'POST', body: file })
          const result = await response.json()
          if (!response.ok || typeof result.text !== 'string') throw new Error(result.error ?? 'Text could not be extracted.')
          next.push({ id: crypto.randomUUID(), name: file.name, text: result.text, truncated: result.truncated === true })
          onChange([...next])
        } catch (error) { errors.push(`${file.name}: ${error instanceof Error ? error.message : 'Text could not be extracted.'}`) }
      }
    } finally { setIssues(errors); setCurrent(''); onBusy(false) }
  }

  return <div className="edu-material-files">
    <label className="form-field"><span><Upload size={15} aria-hidden="true" /> Add PDFs or images</span><input type="file" accept={teachingMaterialAccept} multiple disabled={disabled || !!current || files.length >= teachingMaterialCount} onChange={event => void extract(event)} /></label>
    <p className="assessment-subtle">Up to five files, 4 MB each. Use teaching material only, without student records or personal details. Original files are not saved.</p>
    <p className="assessment-subtle" role="status">{current ? `Extracting ${current}…` : files.length > 0 ? `${files.length} ${files.length === 1 ? 'file ready' : 'files ready'}` : ''}</p>
    {!!issues.length && <ul className="edu-material-errors" role="alert">{issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>}
    {!!files.length && <ul className="edu-material-list">{files.map(file => <li key={file.id}>
      <div className="edu-inline-controls"><FileText size={16} aria-hidden="true" /><strong>{file.name}</strong>
        {onUse && <button type="button" className="secondary-button" disabled={disabled || !!current} onClick={() => onUse(file)}>Add to notes</button>}
        <button type="button" className="text-button" aria-label={`Remove ${file.name}`} disabled={disabled || !!current} onClick={() => onChange(files.filter(item => item.id !== file.id))}><X size={16} aria-hidden="true" /> Remove</button>
      </div>
      {file.truncated && <p className="assessment-subtle">The preview contains the first 8,000 characters. Use a shorter file to extract the rest.</p>}
      <details><summary>Review extracted text</summary><p dir="auto">{file.text}</p></details>
    </li>)}</ul>}
  </div>
}
