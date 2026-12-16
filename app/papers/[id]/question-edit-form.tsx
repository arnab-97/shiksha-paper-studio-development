'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { QuestionText } from '@/components/question-text'

export type QuestionChanges = { question_text: string; marks: number; section_heading: string }

export function QuestionEditForm({ question, onSave, onCancel }: {
  question: QuestionChanges
  onSave: (changes: QuestionChanges) => Promise<void>
  onCancel: () => void
}) {
  const [text, setText] = useState(question.question_text)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const cursor = useRef<[number, number] | null>(null)

  useEffect(() => {
    if (!cursor.current || !field.current) return
    field.current.focus()
    field.current.setSelectionRange(...cursor.current)
    cursor.current = null
  }, [text])

  function underline() {
    const input = field.current
    if (!input) return
    const { selectionStart: start, selectionEnd: end } = input
    if (start === end || !text.slice(start, end).trim()) {
      setError('Select the words to underline first.')
      input.focus()
      return
    }
    const selection = text.slice(start, end)
    if (/<\/?u>/i.test(selection) || text.length + 7 > 3000) {
      setError('Select unformatted words and keep the question under 3,000 characters.')
      return
    }
    setError('')
    cursor.current = [start + 3, end + 3]
    setText(`${text.slice(0, start)}<u>${selection}</u>${text.slice(end)}`)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const data = new FormData(event.currentTarget)
    setSaving(true)
    setError('')
    try {
      await onSave({ question_text: text.trim(), marks: Number(data.get('marks')), section_heading: String(data.get('section_heading')).trim() })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Question changes could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  return <form className="flex flex-col gap-3" onSubmit={submit}>
    <label className="form-field">Question wording<textarea ref={field} rows={5} required minLength={8} maxLength={3000} value={text} onChange={event => setText(event.target.value)} disabled={saving} /></label>
    <div className="flex flex-wrap items-center gap-2"><button className="secondary-button" type="button" disabled={saving} onClick={underline}>Underline selection</button><small className="text-muted-foreground">Select words in the question, then use Underline selection.</small></div>
    <div className="rounded-lg border border-border bg-muted p-3 text-sm"><p className="font-semibold">Preview</p><p><QuestionText text={text} /></p></div>
    <div className="manual-form-grid">
      <label className="form-field">Marks<input name="marks" type="number" min="0.01" max="100" step="0.01" required defaultValue={question.marks} disabled={saving} /></label>
      <label className="form-field">Section heading <small>Use the same heading to group related questions.</small><input name="section_heading" maxLength={180} defaultValue={question.section_heading} disabled={saving} /></label>
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="flex flex-wrap gap-2"><button className="primary-button" type="submit" disabled={saving}>{saving ? 'Saving question…' : 'Save question'}</button><button className="secondary-button" type="button" disabled={saving} onClick={onCancel}>Cancel</button></div>
  </form>
}
