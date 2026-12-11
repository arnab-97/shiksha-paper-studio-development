import { Download, FileCheck2 } from 'lucide-react'
import type { ResultAnalysis } from '@/lib/result-analysis'
import type { StudentPracticeSet } from '@/lib/student-practice'
import { StudentResultInsights } from './student-result-insights'
import { PracticeSetPanel } from './practice-set-panel'

type Props = {
  attemptId: string
  title: string
  subject: string | null
  submittedAt: string | null
  score: number
  totalMarks: number | null
  insight: { analysis: ResultAnalysis; teacherNote: string | null } | null
  questions: Array<{ id: string; question_text: string; marks: number; response?: { awarded_marks: number | null; feedback: string | null } }>
  practice: StudentPracticeSet | null
  setsUsed: number | null
}

export function StudentResultCard({ attemptId, title, subject, submittedAt, score, totalMarks, insight, questions, practice, setsUsed }: Props) {
  const date = submittedAt ? new Date(submittedAt).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }) : null
  const percent = totalMarks && totalMarks > 0 ? Math.round(score * 100 / totalMarks) : null
  const hasMistakes = questions.some(question => Number(question.marks) > Number(question.response?.awarded_marks ?? 0))
  return (
    <article className="student-result-card result-report" aria-labelledby={`result-${attemptId}`}>
      <header className="result-report-header">
        <span className="result-report-icon"><FileCheck2 size={23} aria-hidden="true" /></span>
        <div className="result-report-title">
          <p>{[subject, date && `Submitted ${date}`].filter(Boolean).join(' · ') || 'Released assessment'}</p>
          <h2 id={`result-${attemptId}`} className="text-balance">{title}</h2>
          <span className="result-report-status">{insight ? 'Teacher-reviewed report' : 'Marks released'}</span>
        </div>
        <a className="portal-button result-report-download" href={`/api/student/results/${attemptId}/pdf`} download aria-label={`Download PDF report for ${title}`}><Download size={17} aria-hidden="true" /> Download PDF</a>
      </header>
      <section className="result-report-score" aria-label="Assessment score">
        <div><span>Marks awarded</span><strong>{score}{totalMarks !== null && <small> / {totalMarks}</small>}</strong></div>
        {percent !== null && <div className="result-report-percentage"><div><span>Overall score</span><b>{percent}%</b></div><progress aria-label="Overall score" value={Math.min(100, Math.max(0, percent))} max={100} /></div>}
      </section>
      {questions.length > 0 && <details className="student-result-details">
        <summary>Question-by-question marks</summary>
        <ul>{questions.map((question, index) => <li key={question.id}>
          <div><strong>Question {index + 1}</strong><span>{question.response?.awarded_marks ?? '—'} / {question.marks} marks</span></div>
          <p>{question.question_text}</p>
          {question.response?.feedback && <small>{question.response.feedback}</small>}
        </li>)}</ul>
      </details>}
      {insight && <StudentResultInsights analysis={insight.analysis} teacherNote={insight.teacherNote} />}
      {insight && (hasMistakes || practice) && <PracticeSetPanel attemptId={attemptId} initialSet={practice} initialSetsUsed={setsUsed} canGenerate={hasMistakes} />}
    </article>
  )
}
