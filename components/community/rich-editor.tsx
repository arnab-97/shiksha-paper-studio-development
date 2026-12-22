'use client'

import { useEffect } from 'react'
import type { Editor } from '@tiptap/core'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import { Bold, Italic, List, ListOrdered, Redo2, Underline, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { storyExtensions } from '@/lib/storybook-editor'
import { plainText, type StoryDocument } from '@/lib/storybook-schema'

export function CommunityEditor({ value, label, description, disabled, onChange }: { value: StoryDocument; label: string; description: string; disabled: boolean; onChange: (doc: StoryDocument, text: string) => void }) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: storyExtensions,
    content: value,
    editorProps: { attributes: { class: 'min-h-32 px-3 py-3 text-base leading-relaxed outline-none wrap-break-word [&_ol]:list-decimal [&_ul]:list-disc [&_li]:ms-6 [&_p]:min-h-6 [&_blockquote]:border-s-2 [&_blockquote]:ps-3', role: 'textbox', 'aria-label': label, 'aria-describedby': description, 'aria-multiline': 'true', dir: 'auto' } },
    onUpdate({ editor: active }) {
      const doc = active.getJSON() as StoryDocument
      onChange(doc, plainText(doc))
    },
  })
  useEffect(() => { editor?.setEditable(!disabled, false) }, [editor, disabled])
  return <div className="overflow-hidden rounded-xl border border-input bg-background text-foreground focus-within:ring-2 focus-within:ring-ring/50">
    {editor && <EditorTools editor={editor} />}
    <EditorContent editor={editor} />
  </div>
}

function EditorTools({ editor }: { editor: Editor }) {
  const state = useEditorState({ editor, selector: ({ editor: active }) => ({
    bold: active.isActive('bold'), italic: active.isActive('italic'), underline: active.isActive('underline'),
    bullet: active.isActive('bulletList'), ordered: active.isActive('orderedList'), undo: active.can().undo(), redo: active.can().redo(),
  }) })
  const tools = [
    { name: 'Bold', icon: Bold, pressed: state.bold, run: () => editor.chain().focus().toggleBold().run() },
    { name: 'Italic', icon: Italic, pressed: state.italic, run: () => editor.chain().focus().toggleItalic().run() },
    { name: 'Underline', icon: Underline, pressed: state.underline, run: () => editor.chain().focus().toggleUnderline().run() },
    { name: 'Bulleted list', icon: List, pressed: state.bullet, run: () => editor.chain().focus().toggleBulletList().run() },
    { name: 'Numbered list', icon: ListOrdered, pressed: state.ordered, run: () => editor.chain().focus().toggleOrderedList().run() },
    { name: 'Undo', icon: Undo2, disabled: !state.undo, run: () => editor.chain().focus().undo().run() },
    { name: 'Redo', icon: Redo2, disabled: !state.redo, run: () => editor.chain().focus().redo().run() },
  ]
  return <div className="flex flex-wrap gap-0.5 border-b border-border bg-muted p-1.5" role="group" aria-label="Text formatting">
    {tools.map(({ name, icon: Icon, pressed, disabled, run }) => <Button size="icon-sm" variant={pressed ? 'secondary' : 'ghost'} type="button" key={name} aria-label={name} aria-pressed={pressed} title={name} disabled={disabled} onMouseDown={event => event.preventDefault()} onClick={run}><Icon aria-hidden="true" /></Button>)}
  </div>
}
