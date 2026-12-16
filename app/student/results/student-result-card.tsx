import type { ReactNode } from 'react'
import { BookOpenCheck, ChevronDown, ClipboardList, Download, FileCheck2, PencilLine } from 'lucide-react'
import type { ResultAnalysis } from '@/lib/result-analysis'
import { QuestionText } from '@/components/question-text'
import { formatReportQuestion } from '@/lib/question-format'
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

function ResultDisclosure({ label, icon: Icon, children, initiallyOpen }: {
  label: string
  icon: typeof ClipboardList
  children: ReactNode
  initiallyOpen?: boolean
}) {
  return (
    <details className="result-disclosure" open={initiallyOpen || undefined}>
      <summary>
        <Icon size={18} aria-hidden="true" />
        <span>{label}</span>
        <ChevronDown className="result-disclosure-chevron" size={18} aria-hidden="true" />
      </summary>
      <div className="result-disclosure-body">{children}</div>
    </details>
  )
}

export function StudentResultCard({ attemptId, title, subject, submittedAt, score, totalMarks, insight, questions, practice, setsUsed }: Props) {
  const date = submittedAt ? new Date(submittedAt).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }) : null
  const percent = totalMarks && totalMarks > 0 ? Math.round(score * 100 / totalMarks) : null
  const hasMistakes = questions.some(question => Number(question.marks) > Number(question.response?.awarded_marks ?? 0))
  const hasPractice = Boolean(insight && (hasMistakes || practice))
  const practiceInProgress = Boolean(practice && !practice.completedAt)

  return (
    <article className="result-report" aria-labelledby={`result-${attemptId}`}>
      <header className="result-report-header">
        <div className="result-report-identity">
          <span className="portal-card-icon"><FileCheck2 size={20} aria-hidden="true" /></span>
          <div className="result-report-title">
            <h3 id={`result-${attemptId}`} className="text-balance">{title}</h3>
            <p>{[subject, date && `Submitted ${date}`].filter(Boolean).join(' · ') || 'Released assessment'}</p>
            <span className="result-report-status">{insight ? 'Teacher reviewed' : 'Marks released'}</span>
          </div>
        </div>
        <a className="portal-button portal-button-secondary result-report-download" href={`/api/student/results/${attemptId}/pdf`} download aria-label={`Download PDF report for ${title}`}><Download size={17} aria-hidden="true" /> Download PDF</a>
      </header>

      <section className="result-report-score" aria-label="Assessment score">
        <div className="result-report-marks">
          <span>Marks awarded</span>
          <strong>{score}{totalMarks !== null && <small> / {totalMarks}</small>}</strong>
        </div>
        {percent !== null && <div className="result-report-percentage"><div><span>Overall score</span><strong>{percent}%</strong></div><progress aria-label="Overall score" value={Math.min(100, Math.max(0, percent))} max={100} /></div>}
      </section>

      {(questions.length > 0 || insight || hasPractice) && (
        <div className="result-report-sections">
          {questions.length > 0 && <ResultDisclosure label="Question-by-question marks" icon={ClipboardList}>
            <ol className="result-question-list">{questions.map((question, index) => <li key={question.id}>
              <header className="result-question-top">
                <h4>Question {index + 1}</h4>
                <span className="result-question-score">{question.response?.awarded_marks ?? '—'} / {question.marks} {Number(question.marks) === 1 ? 'mark' : 'marks'}</span>
              </header>
              <p className="result-question-copy"><QuestionText text={formatReportQuestion(question.question_text)} /></p>
              {question.response?.feedback && <p className="result-question-feedback"><strong>Feedback: </strong><QuestionText text={question.response.feedback} /></p>}
            </li>)}</ol>
          </ResultDisclosure>}
          {insight && <ResultDisclosure label="Teacher feedback" icon={BookOpenCheck}>
            <StudentResultInsights analysis={insight.analysis} teacherNote={insight.teacherNote} />
          </ResultDisclosure>}
          {hasPractice && <ResultDisclosure label={practiceInProgress ? 'Practice in progress' : 'Targeted practice'} icon={PencilLine} initiallyOpen={practiceInProgress}>
            <PracticeSetPanel attemptId={attemptId} initialSet={practice} initialSetsUsed={setsUsed} canGenerate={hasMistakes} />
          </ResultDisclosure>}
        </div>
      )}
    </article>
  )
}
