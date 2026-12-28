'use client'

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import useSWR from 'swr'
import { ArrowDown, ArrowUp, BookMarked, ChevronDown, Plus } from 'lucide-react'
import { BusyButton, ConfirmDialog, requestJson, Toast, type ToastState } from './educator-ui'
import { MaterialFiles, type ExtractedMaterial } from './educator-material-files'
import { syllabusNotesLimit } from '@/lib/teaching-material'

type Chapter = { id: string; title: string; topics: string[]; learning_notes: string; target_date: string | null; position: number; created_at: string; updated_at: string }
type Syllabus = { id: string; class_level: number; section: string | null; subject: string; title: string; status: 'active' | 'archived'; position: number; created_at: string; updated_at: string; chapters: Chapter[] }
type ConfirmState = { title: string; description: string; confirmLabel: string; run: () => Promise<void> } | null

const SUBJECTS = ['Mathematics', 'Science', 'English', 'Hindi', 'Bengali', 'Social Science', 'Physics', 'Chemistry', 'Biology']
const updatedFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

function formatUpdated(value: string) { return updatedFormat.format(new Date(value)) }
function formatDate(value: string | null) { return value ? dateFormat.format(new Date(`${value}T00:00:00Z`)) : 'No target date' }
function errorText(cause: unknown) { return cause instanceof Error ? cause.message : 'Something went wrong. Please try again.' }
function sortChapters(chapters: Chapter[]) { return [...chapters].sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id.localeCompare(b.id)) }

function ClassSelect({ defaultValue }: { defaultValue?: number }) {
  return <label className="form-field">Class<select name="classLevel" defaultValue={String(defaultValue ?? 7)} required>{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>Class {index + 1}</option>)}</select></label>
}

function CreateSyllabusForm({ onCreated, onToast }: { onCreated: (id: string) => void; onToast: (toast: ToastState) => void }) {
  const [pending, setPending] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    setPending(true)
    try {
      const result = await requestJson<{ syllabus: Syllabus }>('/api/educator/syllabi', { body: { action: 'create-syllabus', classLevel: form.get('classLevel'), section: form.get('section'), subject: form.get('subject'), title: form.get('title') } })
      formElement.reset()
      onToast({ tone: 'success', text: `Created “${result.syllabus.title}”. Add its chapters next.` })
      onCreated(result.syllabus.id)
    } catch (cause) { onToast({ tone: 'error', text: errorText(cause) }) }
    finally { setPending(false) }
  }
  return <form className="edu-form" onSubmit={submit}>
    <div className="edu-form-grid">
      <ClassSelect />
      <label className="form-field">Section <span className="edu-optional">Optional</span><input name="section" maxLength={10} placeholder="e.g. A" /></label>
      <label className="form-field">Subject<input name="subject" required minLength={2} maxLength={60} list="syllabus-subjects" placeholder="e.g. Science" /><datalist id="syllabus-subjects">{SUBJECTS.map(subject => <option key={subject} value={subject} />)}</datalist></label>
      <label className="form-field wide">Syllabus title<input name="title" required minLength={2} maxLength={100} placeholder="e.g. Class 7 Science · Term 1" /></label>
    </div>
    <div className="edu-form-actions"><BusyButton busy={pending} type="submit"><Plus size={15} aria-hidden="true" /> Save syllabus</BusyButton></div>
  </form>
}

function EditSyllabusForm({ syllabus, onDone, onToast }: { syllabus: Syllabus; onDone: () => void; onToast: (toast: ToastState) => void }) {
  const [pending, setPending] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    setPending(true)
    try {
      await requestJson('/api/educator/syllabi', { method: 'PATCH', body: { action: 'update-syllabus', id: syllabus.id, classLevel: form.get('classLevel'), section: form.get('section'), subject: form.get('subject'), title: form.get('title') } })
      onToast({ tone: 'success', text: 'Syllabus details saved.' })
      onDone()
    } catch (cause) { onToast({ tone: 'error', text: errorText(cause) }) }
    finally { setPending(false) }
  }
  return <form className="edu-form edu-form-inline" onSubmit={submit}>
    <div className="edu-form-grid">
      <ClassSelect defaultValue={syllabus.class_level} />
      <label className="form-field">Section <span className="edu-optional">Optional</span><input name="section" defaultValue={syllabus.section ?? ''} maxLength={10} /></label>
      <label className="form-field">Subject<input name="subject" required minLength={2} maxLength={60} defaultValue={syllabus.subject} list="syllabus-subjects" /><datalist id="syllabus-subjects">{SUBJECTS.map(subject => <option key={subject} value={subject} />)}</datalist></label>
      <label className="form-field wide">Syllabus title<input name="title" required minLength={2} maxLength={100} defaultValue={syllabus.title} /></label>
    </div>
    <div className="edu-form-actions"><BusyButton busy={pending} type="submit">Save changes</BusyButton><button type="button" className="secondary-button" onClick={onDone} disabled={pending}>Cancel</button></div>
  </form>
}

function ChapterNotes({ initial = '', onBusy, disabled }: { initial?: string; onBusy: (busy: boolean) => void; disabled: boolean }) {
  const [notes, setNotes] = useState(initial)
  const [files, setFiles] = useState<ExtractedMaterial[]>([])
  const [message, setMessage] = useState('')
  return <div className="edu-chapter-notes wide">
    <label className="form-field">Learning notes <span className="edu-optional">Optional</span><textarea name="learningNotes" rows={4} value={notes} maxLength={syllabusNotesLimit} onChange={event => { setNotes(event.target.value); setMessage('') }} /></label>
    <p className="assessment-subtle">{notes.length.toLocaleString()} / {syllabusNotesLimit.toLocaleString()} characters. Daily Sprint can reuse these notes without the original files.</p>
    <MaterialFiles files={files} onChange={setFiles} onBusy={onBusy} disabled={disabled} onUse={file => {
      const combined = [notes.trim(), file.text].filter(Boolean).join('\n\n')
      if (combined.length > syllabusNotesLimit) { setMessage('These notes are too long. Shorten them or add the extra material to another chapter.'); return }
      setNotes(combined)
      setFiles(files.filter(item => item.id !== file.id))
      setMessage(`Added text from ${file.name}. Review it before saving the chapter.`)
    }} />
    {message && <p role="status" className="assessment-subtle">{message}</p>}
  </div>
}

function AddChapterForm({ syllabusId, onDone, onToast }: { syllabusId: string; onDone: () => void; onToast: (toast: ToastState) => void }) {
  const [pending, setPending] = useState(false)
  const [extracting, setExtracting] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || extracting) return
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    setPending(true)
    try {
      const result = await requestJson<{ chapter: Chapter }>('/api/educator/syllabi', { body: { action: 'create-chapter', syllabusId, title: form.get('title'), topics: form.get('topics'), learningNotes: form.get('learningNotes'), targetDate: form.get('targetDate') || null } })
      formElement.reset()
      onToast({ tone: 'success', text: `Added chapter “${result.chapter.title}”.` })
      onDone()
    } catch (cause) { onToast({ tone: 'error', text: errorText(cause) }) }
    finally { setPending(false) }
  }
  return <form className="edu-form edu-chapter-form" onSubmit={submit}>
    <div className="edu-form-grid">
      <label className="form-field wide">Chapter title<input name="title" required minLength={2} maxLength={120} placeholder="e.g. Nutrition in Plants" /></label>
      <label className="form-field wide">Topics <span className="edu-optional">Separate with commas or new lines</span><textarea name="topics" rows={2} placeholder="Photosynthesis, Stomata, Insectivorous plants" /></label>
      <ChapterNotes onBusy={setExtracting} disabled={pending} />
      <label className="form-field">Target date <span className="edu-optional">Optional</span><input name="targetDate" type="date" /></label>
    </div>
    <div className="edu-form-actions"><BusyButton busy={pending || extracting} type="submit"><Plus size={15} aria-hidden="true" /> Add chapter</BusyButton><button type="button" className="secondary-button" onClick={onDone} disabled={pending}>Cancel</button></div>
  </form>
}

function EditChapterForm({ chapter, onDone, onToast }: { chapter: Chapter; onDone: () => void; onToast: (toast: ToastState) => void }) {
  const [pending, setPending] = useState(false)
  const [extracting, setExtracting] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || extracting) return
    const form = new FormData(event.currentTarget)
    setPending(true)
    try {
      await requestJson('/api/educator/syllabi', { method: 'PATCH', body: { action: 'update-chapter', id: chapter.id, title: form.get('title'), topics: form.get('topics'), learningNotes: form.get('learningNotes'), targetDate: form.get('targetDate') || null } })
      onToast({ tone: 'success', text: 'Chapter saved.' })
      onDone()
    } catch (cause) { onToast({ tone: 'error', text: errorText(cause) }) }
    finally { setPending(false) }
  }
  return <form className="edu-form edu-chapter-form" onSubmit={submit}>
    <div className="edu-form-grid">
      <label className="form-field wide">Chapter title<input name="title" required minLength={2} maxLength={120} defaultValue={chapter.title} /></label>
      <label className="form-field wide">Topics <span className="edu-optional">Separate with commas or new lines</span><textarea name="topics" rows={2} defaultValue={chapter.topics.join(', ')} /></label>
      <ChapterNotes initial={chapter.learning_notes} onBusy={setExtracting} disabled={pending} />
      <label className="form-field">Target date <span className="edu-optional">Optional</span><input name="targetDate" type="date" defaultValue={chapter.target_date ?? ''} /></label>
    </div>
    <div className="edu-form-actions"><BusyButton busy={pending || extracting} type="submit">Save chapter</BusyButton><button type="button" className="secondary-button" onClick={onDone} disabled={pending}>Cancel</button></div>
  </form>
}

export function SyllabusManager() {
  const { data, error, isLoading, mutate } = useSWR<{ syllabi: Syllabus[] }>('/api/educator/syllabi', url => requestJson<{ syllabi: Syllabus[] }>(url), { shouldRetryOnError: false })
  const syllabi = useMemo(() => data?.syllabi ?? [], [data])
  const [view, setView] = useState<'active' | 'archived' | 'all'>('active')
  const [showCreate, setShowCreate] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [editingSyllabus, setEditingSyllabus] = useState<string | null>(null)
  const [addingChapter, setAddingChapter] = useState<string | null>(null)
  const [editingChapter, setEditingChapter] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<ConfirmState>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)
  const [toast, setToast] = useState<ToastState>(null)
  const initialised = useRef(false)

  useEffect(() => {
    if (initialised.current || !data) return
    initialised.current = true
    setExpanded(new Set(data.syllabi.map(syllabus => syllabus.id)))
  }, [data])

  const visible = useMemo(() => syllabi.filter(syllabus => view === 'all' || syllabus.status === view), [syllabi, view])
  const grouped = useMemo(() => {
    const map = new Map<number, Syllabus[]>()
    for (const syllabus of visible) {
      const list = map.get(syllabus.class_level) ?? []
      list.push(syllabus)
      map.set(syllabus.class_level, list)
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([classLevel, list]) => ({ classLevel, list: [...list].sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id.localeCompare(b.id)) }))
  }, [visible])

  function toggleExpanded(id: string) {
    setExpanded(previous => { const next = new Set(previous); if (next.has(id)) next.delete(id); else next.add(id); return next })
  }

  async function setStatus(syllabus: Syllabus, status: 'active' | 'archived') {
    try {
      await requestJson('/api/educator/syllabi', { method: 'PATCH', body: { action: 'update-syllabus', id: syllabus.id, status } })
      await mutate()
      setToast({ tone: 'success', text: status === 'archived' ? `Archived “${syllabus.title}”.` : `Restored “${syllabus.title}”.` })
    } catch (cause) { setToast({ tone: 'error', text: errorText(cause) }) }
  }

  async function moveSyllabus(group: Syllabus[], syllabus: Syllabus, direction: -1 | 1) {
    const index = group.findIndex(item => item.id === syllabus.id)
    const target = index + direction
    if (index < 0 || target < 0 || target >= group.length) return
    const ids = group.map(item => item.id)
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    try {
      await requestJson('/api/educator/syllabi', { body: { action: 'reorder-syllabi', ids } })
      await mutate()
      setToast({ tone: 'success', text: `Moved “${syllabus.title}” ${direction === -1 ? 'up' : 'down'}.` })
    } catch (cause) { setToast({ tone: 'error', text: errorText(cause) }) }
  }

  async function moveChapter(syllabus: Syllabus, chapters: Chapter[], chapter: Chapter, direction: -1 | 1) {
    const index = chapters.findIndex(item => item.id === chapter.id)
    const target = index + direction
    if (index < 0 || target < 0 || target >= chapters.length) return
    const ids = chapters.map(item => item.id)
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    try {
      await requestJson('/api/educator/syllabi', { body: { action: 'reorder-chapters', syllabusId: syllabus.id, ids } })
      await mutate()
      setToast({ tone: 'success', text: `Moved “${chapter.title}” ${direction === -1 ? 'up' : 'down'}.` })
    } catch (cause) { setToast({ tone: 'error', text: errorText(cause) }) }
  }

  function askArchive(syllabus: Syllabus) {
    setConfirm({
      title: `Archive “${syllabus.title}”?`,
      description: 'Archived syllabi stay in your workspace but are skipped when Daily Sprints and daily facts pick topics. You can restore it at any time.',
      confirmLabel: 'Archive syllabus',
      run: () => setStatus(syllabus, 'archived'),
    })
  }

  function askDeleteSyllabus(syllabus: Syllabus) {
    setConfirm({
      title: `Delete “${syllabus.title}”?`,
      description: `This permanently deletes the syllabus and its ${syllabus.chapters.length} ${syllabus.chapters.length === 1 ? 'chapter' : 'chapters'}. Daily Sprints will stop using it immediately.`,
      confirmLabel: 'Delete syllabus',
      run: async () => {
        await requestJson(`/api/educator/syllabi?syllabus=${encodeURIComponent(syllabus.id)}`, { method: 'DELETE' })
        await mutate()
        setToast({ tone: 'success', text: 'Syllabus deleted.' })
      },
    })
  }

  function askDeleteChapter(syllabus: Syllabus, chapter: Chapter) {
    setConfirm({
      title: `Delete “${chapter.title}”?`,
      description: 'This chapter is removed from the syllabus permanently.',
      confirmLabel: 'Delete chapter',
      run: async () => {
        await requestJson(`/api/educator/syllabi?chapter=${encodeURIComponent(chapter.id)}`, { method: 'DELETE' })
        await mutate()
        setToast({ tone: 'success', text: 'Chapter deleted.' })
      },
    })
  }

  async function runConfirm() {
    if (!confirm) return
    setConfirmBusy(true)
    try { await confirm.run() }
    catch (cause) { setToast({ tone: 'error', text: errorText(cause) }) }
    finally { setConfirmBusy(false); setConfirm(null) }
  }

  return <div className="edu-stack">
    <section className="module-card">
      <div className="section-heading">
        <div><h2>Syllabus manager</h2><p>Create, edit, reorder and archive the syllabi that ground Daily Sprints and daily facts.</p></div>
        <button type="button" className="primary-button" aria-expanded={showCreate} onClick={() => setShowCreate(open => !open)}><Plus size={16} aria-hidden="true" /> New syllabus</button>
      </div>
      {showCreate && <CreateSyllabusForm onToast={setToast} onCreated={id => { setShowCreate(false); setView('active'); setExpanded(previous => new Set(previous).add(id)); setEditingSyllabus(id); void mutate() }} />}
      <div className="edu-toolbar">
        <div className="edu-tabs" role="group" aria-label="Filter syllabi">
          {(['active', 'archived', 'all'] as const).map(tab => <button key={tab} type="button" aria-pressed={view === tab} onClick={() => setView(tab)}>{tab === 'all' ? 'All' : tab === 'active' ? 'Active' : 'Archived'}<span>{tab === 'all' ? syllabi.length : syllabi.filter(syllabus => syllabus.status === tab).length}</span></button>)}
        </div>
      </div>
      {isLoading && <p role="status" className="assessment-subtle">Loading syllabi…</p>}
      {error && <div className="paper-library-error" role="alert"><strong>Could not load your syllabi.</strong><span>{errorText(error)}</span><button type="button" className="text-button" onClick={() => void mutate()}>Try again</button></div>}
      {!isLoading && !error && visible.length === 0 && <div className="module-empty"><span className="empty-icon"><BookMarked size={20} aria-hidden="true" /></span><h3>{view === 'archived' ? 'No archived syllabi' : 'No syllabi yet'}</h3><p>{view === 'archived' ? 'Archived syllabi will appear here so you can restore them.' : 'Add your class syllabus so Daily Sprints and daily facts follow what your class is learning.'}</p>{view !== 'archived' && <button type="button" className="primary-button" onClick={() => setShowCreate(true)}><Plus size={15} aria-hidden="true" /> Create your first syllabus</button>}</div>}
      {grouped.map(({ classLevel, list }) => <section key={classLevel} className="edu-class-group" aria-labelledby={`syllabus-class-${classLevel}`}>
        <h3 id={`syllabus-class-${classLevel}`} className="edu-class-heading">Class {classLevel}<span>{list.length} {list.length === 1 ? 'syllabus' : 'syllabi'}</span></h3>
        {list.map((syllabus, index) => {
          const chapters = sortChapters(syllabus.chapters)
          const open = expanded.has(syllabus.id)
          return <article key={syllabus.id} className={`edu-syllabus${syllabus.status === 'archived' ? ' edu-syllabus-archived' : ''}`}>
            <header className="edu-syllabus-head">
              <div className="edu-syllabus-title">
                <span className="edu-syllabus-icon"><BookMarked size={18} aria-hidden="true" /></span>
                <div><h4>{syllabus.title}</h4><p>{syllabus.subject}{syllabus.section ? ` · Section ${syllabus.section}` : ''} · {chapters.length} {chapters.length === 1 ? 'chapter' : 'chapters'}</p></div>
              </div>
              <div className="edu-syllabus-actions">
                <span className={`status-pill ${syllabus.status === 'active' ? 'status-approved' : 'status-draft'}`}>{syllabus.status}</span>
                <button type="button" className="icon-button" aria-label={`Move ${syllabus.title} up`} disabled={index === 0} onClick={() => void moveSyllabus(list, syllabus, -1)}><ArrowUp size={16} aria-hidden="true" /></button>
                <button type="button" className="icon-button" aria-label={`Move ${syllabus.title} down`} disabled={index === list.length - 1} onClick={() => void moveSyllabus(list, syllabus, 1)}><ArrowDown size={16} aria-hidden="true" /></button>
                <button type="button" className="secondary-button edu-small" aria-expanded={editingSyllabus === syllabus.id} onClick={() => setEditingSyllabus(editingSyllabus === syllabus.id ? null : syllabus.id)}>{editingSyllabus === syllabus.id ? 'Close editor' : 'Edit'}</button>
                {syllabus.status === 'active'
                  ? <button type="button" className="secondary-button edu-small" onClick={() => askArchive(syllabus)}>Archive</button>
                  : <button type="button" className="secondary-button edu-small" onClick={() => void setStatus(syllabus, 'active')}>Restore</button>}
                <button type="button" className="secondary-button edu-small edu-delete" onClick={() => askDeleteSyllabus(syllabus)}>Delete</button>
              </div>
            </header>
            {editingSyllabus === syllabus.id && <EditSyllabusForm syllabus={syllabus} onToast={toast => { setToast(toast); if (toast?.tone === 'success') void mutate() }} onDone={() => { setEditingSyllabus(null); void mutate() }} />}
            <p className="edu-updated">Last updated {formatUpdated(syllabus.updated_at)}</p>
            <div className="edu-chapter-toolbar">
              <button type="button" className="text-button" aria-expanded={open} onClick={() => toggleExpanded(syllabus.id)}><ChevronDown size={15} aria-hidden="true" style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform .15s' }} /> {open ? 'Hide chapters' : `Show chapters (${chapters.length})`}</button>
              <button type="button" className="secondary-button edu-small" aria-expanded={addingChapter === syllabus.id} onClick={() => setAddingChapter(addingChapter === syllabus.id ? null : syllabus.id)}><Plus size={14} aria-hidden="true" /> Add chapter</button>
            </div>
            {addingChapter === syllabus.id && <AddChapterForm syllabusId={syllabus.id} onToast={setToast} onDone={() => { setAddingChapter(null); setExpanded(previous => new Set(previous).add(syllabus.id)); void mutate() }} />}
            {open && (chapters.length > 0
              ? <ol className="edu-chapters">
                {chapters.map((chapter, chapterIndex) => <li key={chapter.id} className="edu-chapter">
                  {editingChapter === chapter.id
                    ? <EditChapterForm chapter={chapter} onToast={setToast} onDone={() => { setEditingChapter(null); void mutate() }} />
                    : <>
                      <div className="edu-chapter-head">
                        <div><h5><span className="edu-chapter-number" aria-hidden="true">{chapterIndex + 1}</span>{chapter.title}</h5><p>Target: {formatDate(chapter.target_date)}</p></div>
                        <div className="edu-chapter-actions">
                          <button type="button" className="icon-button" aria-label={`Move ${chapter.title} up`} disabled={chapterIndex === 0} onClick={() => void moveChapter(syllabus, chapters, chapter, -1)}><ArrowUp size={15} aria-hidden="true" /></button>
                          <button type="button" className="icon-button" aria-label={`Move ${chapter.title} down`} disabled={chapterIndex === chapters.length - 1} onClick={() => void moveChapter(syllabus, chapters, chapter, 1)}><ArrowDown size={15} aria-hidden="true" /></button>
                          <button type="button" className="secondary-button edu-small" onClick={() => setEditingChapter(chapter.id)}>Edit</button>
                          <button type="button" className="secondary-button edu-small edu-delete" onClick={() => askDeleteChapter(syllabus, chapter)}>Delete</button>
                        </div>
                      </div>
                      {chapter.topics.length > 0 && <ul className="edu-topics">{chapter.topics.map(topic => <li key={topic}>{topic}</li>)}</ul>}
                      {chapter.learning_notes && <p className="edu-notes">{chapter.learning_notes}</p>}
                      <p className="edu-updated">Updated {formatUpdated(chapter.updated_at)}</p>
                    </>}
                </li>)}
              </ol>
              : <p className="edu-empty-inline">No chapters yet. Use “Add chapter” to add topics, learning notes and a target date.</p>)}
          </article>
        })}
      </section>)}
    </section>
    <ConfirmDialog open={Boolean(confirm)} title={confirm?.title ?? ''} description={confirm?.description ?? ''} confirmLabel={confirm?.confirmLabel ?? 'Confirm'} busy={confirmBusy} onConfirm={() => void runConfirm()} onCancel={() => { if (!confirmBusy) setConfirm(null) }} />
    <Toast toast={toast} onDismiss={() => setToast(null)} />
  </div>
}
