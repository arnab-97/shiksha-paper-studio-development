'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { Check, UserRoundCheck } from 'lucide-react'
import { createStudentAssessment } from '@/app/assessment-actions'

type Student = { id: string; full_name: string; student_id: string; section: string }
type Paper = { id: string; title: string; class_level: number }
type State = { error?: string; success?: boolean; assessmentId?: string; studentName?: string }

export function CreateStudentAssessmentForm({ paper, students }: { paper: Paper; students: Student[] }) {
  const [state, action, pending] = useActionState<State, FormData>(createStudentAssessment, {})

  return <section className="module-card create-student-assessment">
    <div className="section-heading"><div><h2>Create an exam for one student</h2><p>This approved paper is ready to assign to a student in Class {paper.class_level}.</p></div><span className="paper-file-icon"><UserRoundCheck size={17} /></span></div>
    {state.success ? <div className="assessment-success" role="status"><Check size={15} /><span>Draft created and assigned to {state.studentName}. Generate an access code and publish it from <Link className="text-button" href="/?section=Online%20assessments">Online assessments <span aria-hidden="true">→</span></Link>.</span></div> : students.length ? <form action={action} className="assessment-create-form">
      <input type="hidden" name="paper_id" value={paper.id} />
      <label className="form-field"><span>Student</span><select name="student_id" required defaultValue=""><option value="" disabled>Select one student</option>{students.map(student => <option key={student.id} value={student.id}>{student.full_name} · {student.student_id} · {student.section}</option>)}</select></label>
      <label className="form-field"><span>Exam title</span><input name="title" required minLength={2} maxLength={160} defaultValue={`${paper.title} · Online exam`} /></label>
      <div className="assessment-window-fields"><label className="form-field"><span>Starts at <small>Optional</small></span><input name="starts_at" type="datetime-local" /></label><label className="form-field"><span>Ends at <small>Optional</small></span><input name="ends_at" type="datetime-local" /></label></div>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <button className="primary-button" type="submit" disabled={pending}><UserRoundCheck size={15} />{pending ? 'Creating and assigning…' : 'Create draft for this student'}</button>
      <p className="assessment-subtle">This creates a private draft. Generate an access code and publish it only when ready.</p>
    </form> : <p className="assessment-subtle">No active students are available in this paper’s class yet. Add a student first, then return here.</p>}
  </section>
}
