'use client'

import Link from 'next/link'
import { ArrowLeft, Printer } from 'lucide-react'
import { QuestionText } from '@/components/question-text'
import { BrandLogo } from '@/components/studio-mark'

type Question = { id: string; question_text: string; question_type: string; options: unknown; marks: number; source_position?: number | null; section_heading?: string | null }
type Props = { title: string; subject: string; classLevel: number; examType: string; durationMinutes: number; totalMarks: number; questions: Question[]; backHref?: string; backLabel?: string }
const sectionDefinitions = [
  { title: 'Section A — Objective Questions', types: ['MCQ', 'True/False', 'Fill in the blank', 'Assertion-Reason', 'Match the following'] },
  { title: 'Section B — Short Answer Questions', types: ['Short answer'] },
  { title: 'Section C — Long Answer Questions', types: ['Long answer'] },
  { title: 'Section D — Case-Based Questions', types: ['Case-based'] },
]

function optionsFor(value: unknown) {
  if (!Array.isArray(value)) return []
  return value.map((option, index) => {
    if (typeof option === 'string') return { label: String.fromCharCode(65 + index), text: option }
    if (!option || typeof option !== 'object') return { label: String.fromCharCode(65 + index), text: String(option ?? '') }
    const item = option as Record<string, unknown>
    return { label: String(item.label ?? String.fromCharCode(65 + index)), text: String(item.text ?? item.value ?? '') }
  })
}

export function PrintableAssessment({ title, subject, classLevel, examType, durationMinutes, totalMarks, questions, backHref = '/', backLabel = 'Back to workspace' }: Props) {
  const sections = questions.some(question => question.source_position || question.section_heading)
    ? questions.reduce<Array<{ title: string; questions: Question[] }>>((groups, question) => {
      const title = question.section_heading ?? 'Questions'
      const last = groups.at(-1)
      if (last?.title === title) last.questions.push(question)
      else groups.push({ title, questions: [question] })
      return groups
    }, [])
    : sectionDefinitions.map(section => ({ ...section, questions: questions.filter(question => section.types.includes(question.question_type)) })).filter(section => section.questions.length > 0)
  let questionNumber = 0

  return <main className="printable-assessment-page">
    <div className="print-toolbar"><Link className="back-link" href={backHref}><ArrowLeft size={15} /> {backLabel}</Link><button className="primary-button" type="button" onClick={() => window.print()}><Printer size={15} /> Print / Save as PDF</button></div>
    <article className="printable-assessment">
      <header className="printable-header"><div className="printable-brand"><BrandLogo variant="mono" size={28} /></div><span className="eyebrow">{examType} · CLASS {classLevel}</span><h1>{title}</h1><p>{subject}</p><div className="printable-meta"><span>Time allowed <strong>{durationMinutes} minutes</strong></span><span>Maximum marks <strong>{totalMarks}</strong></span><span>Questions <strong>{questions.length}</strong></span></div></header>
      <div className="print-student-details"><span>Student name <i /></span><span>Student ID <i /></span><span>Section <i /></span><span>Date <i /></span></div>
      <section className="print-instructions"><strong>Instructions</strong><ol><li>Answer all questions. Read each question carefully before you begin.</li><li>Show your working for calculations and written responses.</li><li>Check that you have answered every question before submitting.</li></ol></section>
      <div className="print-question-list">{sections.map(section => <section className="print-question-section" key={section.questions[0].id} aria-label={section.title}>
        <h2 className="print-section-heading">{section.title}<span>{section.questions.length} {section.questions.length === 1 ? 'question' : 'questions'}</span></h2>
        {section.questions.map(question => {
          const options = optionsFor(question.options)
          const lines = Math.min(10, Math.max(2, Math.ceil(Number(question.marks) * 1.5)))
          questionNumber += 1
          return <article className="print-question" key={question.id}><div className="print-question-title"><strong>Q{questionNumber}.</strong><QuestionText text={question.question_text} /><b>{question.marks} {Number(question.marks) === 1 ? 'mark' : 'marks'}</b></div>{options.length > 0 && <ol className="print-options" type="A">{options.map((option, optionIndex) => <li key={`${option.label}-${optionIndex}`}><QuestionText text={option.text} /></li>)}</ol>}<div className="print-answer-lines" aria-hidden="true">{Array.from({ length: options.length ? 1 : lines }, (_, lineIndex) => <span key={lineIndex} />)}</div></article>
        })}
      </section>)}</div>
      <footer className="printable-footer">End of question paper · {questions.length} questions · {totalMarks} marks</footer>
    </article>
  </main>
}
