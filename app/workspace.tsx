'use client'

import { useActionState, useState } from 'react'
import Link from 'next/link'
import { BookOpen, BookOpenCheck, Boxes, BrainCircuit, Check, ChevronDown, CircleHelp, Clock3, FileCheck2, FilePlus2, FileText, GraduationCap, LayoutDashboard, Library, LogOut, Menu, Plus, Search, Settings2, ShieldCheck, Sparkles, Users, X } from 'lucide-react'
import { createPaper, signOut } from './actions'
import { TextbookUpload } from './textbook-upload'
import { ParseTextbookButton } from './parse-textbook-button'
import { AiConnectionCheck } from './ai-connection-check'

type Paper = { id: string; title: string; subject: string; class_level: number; total_marks: number; status: string; question_count: number; created_at: string }
type Textbook = { id: string; title: string; subject: string; class_level: number; status: string; page_count: number; created_at: string }
type Props = { email: string; papers: Paper[]; textbooks: Textbook[]; studentsCount: number; assessmentsCount: number }
type FormState = { error?: string; success?: boolean }

const initialState: FormState = {}
const navigation = [
  { label: 'Overview', icon: LayoutDashboard, group: 'WORKSPACE' },
  { label: 'Textbook library', icon: Library, group: 'WORKSPACE' },
  { label: 'Question papers', icon: FileText, group: 'WORKSPACE' },
  { label: 'Question bank', icon: Boxes, group: 'WORKSPACE' },
  { label: 'Online assessments', icon: FileCheck2, group: 'SCHOOL' },
  { label: 'Students', icon: Users, group: 'SCHOOL' },
  { label: 'AI settings', icon: Settings2, group: 'SCHOOL' },
]

function CreatePaperForm({ onClose }: { onClose: () => void }) {
  const [state, action, pending] = useActionState(async (_state: FormState, formData: FormData) => {
    const result = await createPaper(formData)
    return result
  }, initialState)

  if (state.success) return <div className="modal-success"><span className="success-icon"><Check size={22} /></span><h3>Draft saved</h3><p>Your paper is in drafts. Add your source material and question blueprint before generating.</p><button className="primary-button" onClick={onClose}>Back to workspace</button></div>

  return <form action={action} className="paper-form">
    <div className="form-grid">
      <label className="form-field wide">Paper name<input name="title" required placeholder="e.g. Mathematics · Unit Test 2" /></label>
      <label className="form-field">Education board<select name="board" defaultValue="CBSE"><option>CBSE</option><option>ICSE</option><option>WBBSE</option><option>WBCHSE</option><option>Maharashtra Board</option><option>Other</option></select></label>
      <label className="form-field">Class<select name="class_level" defaultValue="8">{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>Class {index + 1}</option>)}</select></label>
      <label className="form-field">Subject<select name="subject" defaultValue="Mathematics"><option>Mathematics</option><option>Science</option><option>English</option><option>Hindi</option><option>Bengali</option><option>Social Science</option><option>Physics</option><option>Chemistry</option><option>Biology</option><option>Other</option></select></label>
      <label className="form-field">Examination type<select name="exam_type" defaultValue="Unit Test"><option>Class Test</option><option>Weekly Test</option><option>Unit Test</option><option>Half-Yearly</option><option>Annual Examination</option><option>Practice Quiz</option></select></label>
      <label className="form-field">Maximum marks<input name="total_marks" type="number" min="1" max="1000" defaultValue="40" required /></label>
      <label className="form-field">Duration (minutes)<input name="duration_minutes" type="number" min="1" max="1440" defaultValue="60" required /></label>
    </div>
    <div className="draft-note"><ShieldCheck size={16} /><span>This creates a private draft only. Nothing is generated or published until you review it.</span></div>
    {state.error && <p className="form-error" role="alert">{state.error}</p>}
    <div className="modal-actions"><button className="secondary-button" type="button" onClick={onClose}>Cancel</button><button className="primary-button" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save draft'} <ArrowIcon /></button></div>
  </form>
}

function ArrowIcon() { return <span aria-hidden="true">→</span> }

export function EducatorWorkspace({ email, papers, textbooks, studentsCount, assessmentsCount }: Props) {
  const [active, setActive] = useState('Overview')
  const [modalOpen, setModalOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const firstName = email.split('@')[0].split(/[._-]/)[0]
  const counts = [
    { label: 'Question papers', value: papers.length, detail: 'in your workspace', icon: FileText, tone: 'blue' },
    { label: 'Textbooks', value: textbooks.length, detail: 'in your library', icon: BookOpen, tone: 'green' },
    { label: 'Students', value: studentsCount, detail: 'across your classes', icon: GraduationCap, tone: 'amber' },
    { label: 'Assessments', value: assessmentsCount, detail: 'created so far', icon: FileCheck2, tone: 'violet' },
  ]

  return <main className="app-shell">
    {sidebarOpen && <button aria-label="Close navigation" className="mobile-scrim" onClick={() => setSidebarOpen(false)} />}
    <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
      <div className="brand-lockup"><span className="brand-symbol"><BookOpenCheck size={19} /></span><span>shiksha<span className="brand-muted">.studio</span></span></div>
      <div className="school-switcher"><div className="school-avatar">S</div><div className="school-meta"><strong>School workspace</strong><span>Educator account</span></div><ChevronDown size={15} /></div>
      {['WORKSPACE', 'SCHOOL'].map(group => <nav className="nav-group" aria-label={group.toLowerCase()} key={group}><span className="nav-caption">{group}</span>{navigation.filter(item => item.group === group).map(item => <button key={item.label} className={`nav-item ${active === item.label ? 'nav-active' : ''}`} onClick={() => { setActive(item.label); setSidebarOpen(false) }}><item.icon size={17} strokeWidth={1.8} /><span>{item.label}</span>{item.label === 'AI settings' && <span className="nav-dot" />}</button>)}</nav>)}
      <div className="sidebar-bottom"><div className="help-card"><span className="help-icon"><CircleHelp size={17} /></span><strong>Need a hand?</strong><p>Find your way around the workspace.</p><button onClick={() => setActive('Help centre')}>Visit help centre <ArrowIcon /></button></div><div className="profile-row"><div className="profile-avatar">{firstName.slice(0, 1).toUpperCase()}</div><div className="profile-meta"><strong>{firstName}</strong><span>School administrator</span></div><form action={signOut}><button className="icon-button logout-button" aria-label="Sign out" title="Sign out"><LogOut size={17} /></button></form></div></div>
    </aside>
    <section className="main-panel">
      <header className="topbar"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}><Menu size={19} /></button><div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{active}</strong></div><div className="topbar-right"><span className="secure-label"><ShieldCheck size={15} /> Private workspace</span><button className="icon-button search-button" aria-label="Search workspace" onClick={() => setActive('Question papers')}><Search size={18} /></button><div className="top-avatar">{firstName.slice(0, 1).toUpperCase()}</div></div></header>
      <div className="page-content">
        <div className="welcome-row"><div><div className="eyebrow">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}</div><h1>{active === 'Overview' ? <>Good morning, {firstName}<span className="heading-period">.</span></> : active}</h1><p className="welcome-subtitle">{active === 'Overview' ? 'Here’s what’s happening in your school workspace.' : sectionDescription(active)}</p></div><button className="primary-button create-button" onClick={() => setModalOpen(true)}><Plus size={17} /> Create a paper</button></div>
        {active === 'Overview' ? <>
          <div className="stat-grid">{counts.map(item => <article className="stat-card" key={item.label}><div className={`stat-icon ${item.tone}`}><item.icon size={18} strokeWidth={1.8} /></div><p>{item.label}</p><div className="stat-bottom"><strong>{item.value}</strong><span>{item.detail}</span></div></article>)}</div>
          <section className="feature-banner"><div className="feature-copy"><span className="feature-tag"><Sparkles size={13} /> YOUR NEXT STEP</span><h2>Start with the source.<br />Build a better assessment.</h2><p>Upload a textbook chapter, then shape a paper around what your students are learning.</p><button className="feature-button" onClick={() => setActive('Textbook library')}>Explore your library <ArrowIcon /></button></div><div className="feature-art" aria-hidden="true"><div className="art-sheet sheet-back"><span /><span /><span /></div><div className="art-sheet sheet-front"><BookOpen size={26} /><span /><span /><span /></div><div className="art-spark"><Sparkles size={17} /></div><div className="art-orbit" /></div></section>
          <section className="paper-section"><div className="section-heading"><div><h2>Recent papers</h2><p>Your latest drafts and assessments</p></div><button className="text-button" onClick={() => setActive('Question papers')}>View all papers <ArrowIcon /></button></div>
            {papers.length ? <div className="paper-table-wrap"><table className="paper-table"><thead><tr><th>Paper</th><th>Class</th><th>Questions</th><th>Status</th><th>Created</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{papers.slice(0, 5).map(paper => <tr key={paper.id}><td><div className="paper-name"><span className="paper-file-icon"><FileText size={16} /></span><div><strong>{paper.title}</strong><small>{paper.subject} · {paper.total_marks} marks</small></div></div></td><td>Class {paper.class_level}</td><td>{paper.question_count}</td><td><span className={`status-pill status-${paper.status}`}>{paper.status}</span></td><td>{new Date(paper.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</td><td><Link className="text-button table-open-link" href={`/papers/${paper.id}`}>Open <ArrowIcon /></Link></td></tr>)}</tbody></table></div> : <div className="empty-papers"><div className="empty-icon"><FilePlus2 size={19} /></div><div><strong>Your first paper starts here</strong><p>Create a draft, then add chapters and a question blueprint.</p></div><button className="secondary-button" onClick={() => setModalOpen(true)}>Create a draft <ArrowIcon /></button></div>}
          </section>
          <div className="trust-strip"><ShieldCheck size={15} /><span>Questions are always reviewed by an educator before they can be shared with students.</span><span className="trust-divider" /> <span>AI generation is off until your model is configured.</span></div>
        </> : <SectionContent active={active} papers={papers} textbooks={textbooks} studentsCount={studentsCount} assessmentsCount={assessmentsCount} onCreate={() => setModalOpen(true)} />}
      </div>
    </section>
    {modalOpen && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setModalOpen(false) }}><section className="create-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-header"><div><span className="eyebrow">NEW ASSESSMENT</span><h2 id="modal-title">Create a paper draft</h2><p>Set the basics. You can refine the blueprint next.</p></div><button className="icon-button" aria-label="Close dialog" onClick={() => setModalOpen(false)}><X size={19} /></button></div><CreatePaperForm onClose={() => setModalOpen(false)} /></section></div>}
  </main>
}

function sectionDescription(active: string) {
  const descriptions: Record<string, string> = {
    'Textbook library': 'Keep your curriculum materials organized and ready to use.',
    'Question papers': 'Review drafts and manage your school’s assessment papers.',
    'Question bank': 'Questions are added here after they are reviewed and approved.',
    'Online assessments': 'Share approved papers with your classes when they are ready.',
    Students: 'Manage student access for your school workspace.',
    'AI settings': 'Configure and verify your document and question-generation models.',
    'Help centre': 'Guidance for setting up your educator workspace.',
  }
  return descriptions[active] ?? 'Manage your school workspace.'
}

function SectionContent({ active, papers, textbooks, studentsCount, assessmentsCount, onCreate }: { active: string; papers: Paper[]; textbooks: Textbook[]; studentsCount: number; assessmentsCount: number; onCreate: () => void }) {
  if (active === 'Question papers') return <section className="module-card"><div className="section-heading"><div><h2>All question papers</h2><p>{papers.length} {papers.length === 1 ? 'paper' : 'papers'} in your workspace</p></div><button className="primary-button" onClick={onCreate}><Plus size={16} /> New paper</button></div>{papers.length ? <div className="paper-table-wrap"><table className="paper-table"><thead><tr><th>Paper</th><th>Class</th><th>Marks</th><th>Status</th><th>Created</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{papers.map(paper => <tr key={paper.id}><td><div className="paper-name"><span className="paper-file-icon"><FileText size={16} /></span><div><strong>{paper.title}</strong><small>{paper.subject}</small></div></div></td><td>Class {paper.class_level}</td><td>{paper.total_marks}</td><td><span className={`status-pill status-${paper.status}`}>{paper.status}</span></td><td>{new Date(paper.created_at).toLocaleDateString('en-IN')}</td><td><Link className="text-button table-open-link" href={`/papers/${paper.id}`}>Review <ArrowIcon /></Link></td></tr>)}</tbody></table></div> : <EmptyState icon={<FileText size={20} />} title="No papers yet" copy="Save a draft first. It will appear here for you to continue working on." action={onCreate} />}</section>
  if (active === 'Textbook library') return <div className="library-stack"><section className="module-card"><div className="section-heading"><div><h2>Your source materials</h2><p>{textbooks.length} {textbooks.length === 1 ? 'textbook' : 'textbooks'} saved</p></div><span className="coming-soon-pill">EXTRACTION NOT ENABLED</span></div>{textbooks.length ? <div className="paper-table-wrap"><table className="paper-table"><thead><tr><th>Document</th><th>Class</th><th>Status</th><th>Added</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{textbooks.map(book => <tr key={book.id}><td><div className="paper-name"><span className="paper-file-icon"><BookOpen size={16} /></span><div><strong>{book.title}</strong><small>{book.subject}</small></div></div></td><td>Class {book.class_level}</td><td><span className={`status-pill ${book.status === 'ready' ? 'status-approved' : book.status === 'failed' ? 'status-review' : 'status-draft'}`}>{book.status === 'ready' ? `Ready · ${book.page_count} pages` : book.status}</span></td><td>{new Date(book.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</td><td><ParseTextbookButton textbookId={book.id} /></td></tr>)}</tbody></table></div> : <EmptyState icon={<Library size={20} />} title="Build your source library" copy="Upload a textbook PDF or page image. Your documents are stored privately; parsing is not enabled yet." />}</section><TextbookUpload /></div>
  if (active === 'Students') return <section className="module-card"><div className="section-heading"><div><h2>Student roster</h2><p>{studentsCount} student accounts</p></div><span className="coming-soon-pill">ACCOUNT SETUP IN PROGRESS</span></div><EmptyState icon={<Users size={20} />} title="Student management is not enabled yet" copy="Student sign-in and roster management require a dedicated secure credential flow before accounts can be created." /></section>
  if (active === 'Online assessments') return <section className="module-card"><div className="section-heading"><div><h2>Assessments</h2><p>{assessmentsCount} assessments in your workspace</p></div></div><EmptyState icon={<Clock3 size={20} />} title="No assessment distribution yet" copy="Assessment scheduling, hashed access codes and student attempts will appear here once publishing is configured." /></section>
  if (active === 'Question bank') return <section className="module-card"><div className="section-heading"><div><h2>Reviewed questions</h2><p>Only educator-approved questions belong in your shared bank.</p></div><span className="coming-soon-pill">REVIEW REQUIRED</span></div><EmptyState icon={<Boxes size={20} />} title="Your question bank is ready for reviewed content" copy="Questions are never auto-approved. Generated items will be stored here only after educator review." /></section>
  if (active === 'AI settings') return <section className="module-card settings-card"><div className="settings-icon"><BrainCircuit size={20} /></div><div className="settings-content"><h2>AI model connection</h2><p>Verify your NVIDIA API credential and confirm that each selected model is available to your account before starting any generation work.</p><div className="settings-status"><span className="status-indicator" /> Model connection has not been tested</div><div className="settings-callout"><ShieldCheck size={16} /><span>AI results remain drafts with educator review required. The API credential is used only by server-side routes.</span></div><AiConnectionCheck /></div></section>
  return <section className="module-card"><div className="section-heading"><div><h2>{active}</h2><p>{sectionDescription(active)}</p></div></div><EmptyState icon={<CircleHelp size={20} />} title="This workspace section is being set up" copy="No sample records are displayed. Your connected database is the source of truth." /></section>
}

function EmptyState({ icon, title, copy, action }: { icon: React.ReactNode; title: string; copy: string; action?: () => void }) {
  return <div className="module-empty"><span className="empty-icon">{icon}</span><h3>{title}</h3><p>{copy}</p>{action && <button className="secondary-button" onClick={action}>Create a draft <ArrowIcon /></button>}</div>
}
