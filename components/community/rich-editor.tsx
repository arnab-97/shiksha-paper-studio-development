'use client'

import { useEffect } from 'react'
import type { Editor } from '@tiptap/core'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import { Bold, Italic, List, ListOrdered, Redo2, Underline, Undo2 } from 'lucide-react'
import { storyExtensions } from '@/lib/storybook-editor'
import { plainText, type StoryDocument } from '@/lib/storybook-schema'

export function CommunityEditor({ value, label, description, disabled, onChange }: { value: StoryDocument; label: string; description: string; disabled: boolean; onChange: (doc: StoryDocument, text: string) => void }) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: storyExtensions,
    content: value,
    editorProps: { attributes: { class: 'sc-editor-content', role: 'textbox', 'aria-label': label, 'aria-describedby': description, 'aria-multiline': 'true', dir: 'auto' } },
    onUpdate({ editor: active }) {
      const doc = active.getJSON() as StoryDocument
      onChange(doc, plainText(doc))
    },
  })
  useEffect(() => { editor?.setEditable(!disabled, false) }, [editor, disabled])
  return <div className={disabled ? 'sc-editor sc-editor-disabled' : 'sc-editor'}>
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
  return <div className="sc-toolbar" role="group" aria-label="Text formatting">
    {tools.map(({ name, icon: Icon, pressed, disabled, run }) => <button
      type="button"
      key={name}
      className="sc-tool"
      aria-label={name}
      aria-pressed={pressed}
      title={name}
      disabled={disabled}
      onMouseDown={event => event.preventDefault()}
      onClick={run}
    ><Icon size={17} aria-hidden="true" /></button>)}
  </div>
}
