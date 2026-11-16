'use client'

import Link from 'next/link'
import { ArrowLeft, Printer } from 'lucide-react'

type Question = { id: string; question_text: string; question_type: string; options: unknown; marks: number }
type Props = { title: string; subject: string; classLevel: number; examType: string; durationMinutes: number; totalMarks: number; questions: Question[] }

function optionsFor(value: unknown) {
  if (!Array.isArray(value)) return []
  return value.map((option, index) => {
    if (typeof option === 'string') return { label: String.fromCharCode(65 + index), text: option }
    if (!option || typeof option !== 'object') return { label: String.fromCharCode(65 + index), text: String(option ?? '') }
    const item = option as Record<string, unknown>
    return { label: String(item.label ?? String.fromCharCode(65 + index)), text: String(item.text ?? item.value ?? '') }
  })
}

export function PrintableAssessment({ title, subject, classLevel, examType, durationMinutes, totalMarks, questions }: Props) {
  return <main className="printable-assessment-page">
    <div className="print-toolbar"><Link className="back-link" href="/"><ArrowLeft size={15} /> Back to workspace</Link><button className="primary-button" type="button" onClick={() => window.print()}><Printer size={15} /> Print / Save as PDF</button></div>
    <article className="printable-assessment">
      <header className="printable-header"><span className="eyebrow">{examType} · CLASS {classLevel}</span><h1>{title}</h1><p>{subject}</p><div className="printable-meta"><span>Time allowed <strong>{durationMinutes} minutes</strong></span><span>Maximum marks <strong>{totalMarks}</strong></span><span>Questions <strong>{questions.length}</strong></span></div></header>
      <div className="print-student-details"><span>Student name <i /></span><span>Student ID <i /></span><span>Section <i /></span><span>Date <i /></span></div>
      <section className="print-instructions"><strong>Instructions</strong><ol><li>Answer all questions. Read each question carefully before you begin.</li><li>Show your working for calculations and written responses.</li><li>Check that you have answered every question before submitting.</li></ol></section>
      <div className="print-question-list">{questions.map((question, index) => {
        const options = optionsFor(question.options)
        const lines = Math.min(10, Math.max(2, Math.ceil(Number(question.marks) * 1.5)))
        return <section className="print-question" key={question.id}><div className="print-question-title"><strong>Q{index + 1}.</strong><span>{question.question_text}</span><b>{question.marks} {Number(question.marks) === 1 ? 'mark' : 'marks'}</b></div>{options.length > 0 && <ol className="print-options" type="A">{options.map((option, optionIndex) => <li key={`${option.label}-${optionIndex}`}>{option.text}</li>)}</ol>}<div className="print-answer-lines" aria-hidden="true">{Array.from({ length: options.length ? 1 : lines }, (_, lineIndex) => <span key={lineIndex} />)}</div></section>
      })}</div>
      <footer className="printable-footer">End of question paper · {questions.length} questions · {totalMarks} marks</footer>
    </article>
  </main>
}
