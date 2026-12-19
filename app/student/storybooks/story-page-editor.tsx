"use client"

import type { Editor } from '@tiptap/core'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import { Bold, Italic, List, ListOrdered, Quote, Redo2, Sparkles, Underline, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { applyPassage, capturePassage, storyExtensions } from '@/lib/storybook-editor'
import { documentSchema, type StoryPage, type StorySnapshot } from '@/lib/storybook-schema'
import { StoryDialog } from './story-controls'
import { StoryPageLayout } from './story-page-layout'

export type PassageRequest = { pageId: string; from: number; to: number; slice: string; instruction: string }
type Passage = Omit<PassageRequest, 'instruction'> & { original: string[]; doc: string; revision?: number; replacement?: string[] }
type EditorProps = { page: StoryPage; index: number; typography?: StorySnapshot['typography']; source?: string; update: (doc: StoryPage['doc']) => void; unavailable: boolean; suggest: (selection: PassageRequest) => Promise<{ replacement: string[]; revision: number }>; isCurrent: (revision: number) => boolean }

export function StoryPageEditor(props: EditorProps) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: storyExtensions,
    content: props.page.doc,
    editorProps: { attributes: { class: 'story-prose story-writing', 'aria-label': 'Story page text', role: 'textbox', 'aria-multiline': 'true' } },
    onUpdate({ editor }) { props.update(editor.getJSON() as StoryPage['doc']) },
  })
  // A TipTap state watcher initialized with a null editor needs a transaction to refresh its snapshot.
  if (!editor) return <p className="story-muted" role="status">Opening page…</p>
  return <MountedStoryPageEditor {...props} editor={editor} />
}

function MountedStoryPageEditor({ editor, page, index, typography, source, unavailable, suggest, isCurrent }: EditorProps & { editor: Editor }) {
  const [passage, setPassage] = useState<Passage | null>(null)
  const [instruction, setInstruction] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const state = useEditorState({ editor, selector: ({ editor: active }) => ({ selected: !!capturePassage(active.state.doc, active.state.selection.from, active.state.selection.to), bold: active.isActive('bold'), italic: active.isActive('italic'), underline: active.isActive('underline'), bullet: active.isActive('bulletList'), ordered: active.isActive('orderedList'), quote: active.isActive('blockquote'), heading: active.isActive('heading', { level: 2 }), undo: active.can().undo(), redo: active.can().redo() }) })
  const actions = [
    { name: 'Heading', icon: null, active: state.heading, run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { name: 'Bold', icon: Bold, active: state.bold, run: () => editor.chain().focus().toggleBold().run() },
    { name: 'Italic', icon: Italic, active: state.italic, run: () => editor.chain().focus().toggleItalic().run() },
    { name: 'Underline', icon: Underline, active: state.underline, run: () => editor.chain().focus().toggleUnderline().run() },
    { name: 'Bulleted list', icon: List, active: state.bullet, run: () => editor.chain().focus().toggleBulletList().run() },
    { name: 'Numbered list', icon: ListOrdered, active: state.ordered, run: () => editor.chain().focus().toggleOrderedList().run() },
    { name: 'Quote', icon: Quote, active: state.quote, run: () => editor.chain().focus().toggleBlockquote().run() },
    { name: 'Undo', icon: Undo2, disabled: !state.undo, run: () => editor.chain().focus().undo().run() },
    { name: 'Redo', icon: Redo2, disabled: !state.redo, run: () => editor.chain().focus().redo().run() },
  ]
  function open() {
    if (!editor) return
    const { doc, selection: { from, to } } = editor.state
    const capture = capturePassage(doc, from, to)
    if (!capture) return
    setError(''); setInstruction(''); setPassage({ pageId: page.id, from, to, slice: capture.slice, original: capture.ranges.map(range => range.text), doc: JSON.stringify(doc.toJSON()) })
  }
  async function request() {
    if (!passage || !instruction.trim()) return
    setError(''); setBusy(true)
    try { setPassage({ ...passage, ...await suggest({ pageId: passage.pageId, from: passage.from, to: passage.to, slice: passage.slice, instruction }) }) }
    catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }
  function apply() {
    if (!passage?.replacement || !editor) return
    if (passage.revision === undefined || !isCurrent(passage.revision) || JSON.stringify(editor.state.doc.toJSON()) !== passage.doc) { setError('The page has changed. Discard this suggestion and select the text again.'); return }
    const tr = applyPassage(editor.state.tr, passage.from, passage.to, passage.slice, passage.replacement)
    if (!tr || !documentSchema.safeParse(tr.doc.toJSON()).success) { setError('This text can’t be replaced safely. Try a shorter selection.'); return }
    editor.view.dispatch(tr)
    setPassage(null)
    editor.commands.focus()
  }
  return <>
    <div className="story-format" role="group" aria-label="Text formatting">
      {actions.map(({ name, icon: Icon, active, disabled, run }) => <button key={name} type="button" className="story-icon-button" aria-label={name} aria-pressed={active} title={name} disabled={disabled} onMouseDown={event => event.preventDefault()} onClick={run}>{Icon ? <Icon size={17} aria-hidden="true" /> : <b aria-hidden="true">H</b>}</button>)}
    </div>
    <StoryPageLayout page={page} number={index + 1} typography={typography} source={source} editing><EditorContent editor={editor} /></StoryPageLayout>
    <div className="story-selection-bar"><button className="portal-button portal-button-secondary" disabled={!state.selected || unavailable} onMouseDown={event => event.preventDefault()} onClick={open}><Sparkles size={16} aria-hidden="true" /> Improve a passage</button><p>{unavailable ? 'Text credits are unavailable. You can still write.' : 'Select a passage to try simpler words, more dialogue, or a new tone.'}</p></div>
    {passage && <StoryDialog title="Improve a passage" onClose={() => { if (!busy) setPassage(null) }}>
      <div className="story-suggestion"><strong>Before · Your writing</strong>{passage.original.map((text, i) => <p key={i} dir="auto">{text}</p>)}</div>
      {passage.replacement ? <><div className="story-suggestion"><strong>After · AI suggestion</strong>{passage.replacement.map((text, i) => <p key={i} dir="auto">{text}</p>)}</div><div className="story-actions"><button className="portal-button story-primary" onClick={apply}>Apply</button><button className="portal-button portal-button-secondary" onClick={() => { setPassage(null); editor.commands.focus() }}>Keep mine</button></div></> : <>
        <div className="story-actions" role="group" aria-label="Suggested instructions">{['Make it funnier', 'Use simpler words', 'Add dialogue'].map(label => <button className="portal-button portal-button-secondary" key={label} disabled={busy} aria-pressed={instruction === label} onClick={() => setInstruction(label)}>{label}</button>)}</div>
        <label className="story-field">What should change?<textarea maxLength={400} disabled={busy} value={instruction} onChange={event => setInstruction(event.target.value)} /></label>
        <button className="portal-button story-primary" disabled={busy || !instruction.trim()} onClick={request}>{busy ? 'Making a suggestion…' : 'Suggest a change · 1 text credit'}</button>
      </>}{error && <p className="story-error" role="alert">{error}</p>}
    </StoryDialog>}
  </>
}
