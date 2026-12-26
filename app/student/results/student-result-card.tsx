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
  return <details className="result-disclosure" open={initiallyOpen || undefined}>
    <summary><Icon size={18} aria-hidden="true" /><span>{label}</span><ChevronDown className="result-disclosure-chevron" size={18} aria-hidden="true" /></summary>
    <div className="result-disclosure-body">{children}</div>
  </details>
}

function ScoreRing({ percent, subject }: { percent: number | null; subject: string | null }) {
  if (percent === null) return <span className="result-score-unavailable">Score recorded</span>
  const mastery = percent >= 80 ? 'high' : percent >= 40 ? 'developing' : 'needs-work'
  return <span className="result-score-ring" data-mastery={mastery} role="img" aria-label={`${subject ?? 'Assessment'} score: ${percent}%`}>
    <svg viewBox="0 0 44 44" aria-hidden="true">
      <circle className="result-score-ring-track" cx="22" cy="22" r="17" pathLength="100" />
      <circle className="result-score-ring-value" cx="22" cy="22" r="17" pathLength="100" style={{ strokeDasharray: `${percent} 100` }} />
    </svg>
    <strong>{percent}%</strong>
  </span>
}

export function StudentResultCard({ attemptId, title, subject, submittedAt, score, totalMarks, insight, questions, practice, setsUsed }: Props) {
  const date = submittedAt ? new Date(submittedAt).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }) : null
  const percent = totalMarks && totalMarks > 0 ? Math.max(0, Math.min(100, Math.round(score * 100 / totalMarks))) : null
  const hasMistakes = questions.some(question => Number(question.marks) > Number(question.response?.awarded_marks ?? 0))
  const hasPractice = Boolean(insight && (hasMistakes || practice))
  const practiceInProgress = Boolean(practice && !practice.completedAt)

  return <article className="result-report" aria-labelledby={`result-${attemptId}`}>
    <header className="result-report-header">
      <details className="result-report-disclosure">
        <summary className="result-report-summary">
          <span className="portal-card-icon" aria-hidden="true"><FileCheck2 size={20} /></span>
          <span className="result-report-title">
            <span className="result-report-subject">{subject ?? 'Assessment'}</span>
            <h3 id={`result-${attemptId}`} className="result-report-name">{title}</h3>
            <span className="result-report-date">{date ? `Submitted ${date}` : 'Released assessment'}</span>
            <span className="result-report-status">{insight ? 'Teacher reviewed' : 'Marks released'}</span>
          </span>
          <ScoreRing percent={percent} subject={subject} />
          <span className="result-report-expand">Review report <ChevronDown size={17} aria-hidden="true" /></span>
        </summary>
        <div className="result-report-body">
          <section className="result-report-score" aria-label="Assessment score">
            <div className="result-report-marks"><span>Marks awarded</span><strong>{score}{totalMarks !== null && <small> / {totalMarks}</small>}</strong></div>
            {percent !== null && <div className="result-report-percentage"><div><span>Overall score</span><strong>{percent}%</strong></div><progress aria-label="Overall score" value={percent} max={100} /></div>}
          </section>
          {(questions.length > 0 || insight || hasPractice) && <div className="result-report-sections">
            {questions.length > 0 && <ResultDisclosure label="Question-by-question marks" icon={ClipboardList}>
              <ol className="result-question-list">{questions.map((question, index) => <li key={question.id}>
                <details className="result-question">
                  <summary className="result-question-top">
                    <h4>Question {index + 1}</h4>
                    <span className="result-question-score">{question.response?.awarded_marks ?? '—'} / {question.marks}</span>
                    <ChevronDown className="result-question-chevron" size={16} aria-hidden="true" />
                  </summary>
                  <div className="result-question-body">
                    <p className="result-question-copy"><QuestionText text={formatReportQuestion(question.question_text)} /></p>
                    {question.response?.feedback && <p className="result-question-feedback"><strong>Feedback: </strong><QuestionText text={question.response.feedback} /></p>}
                  </div>
                </details>
              </li>)}</ol>
            </ResultDisclosure>}
            {insight && <ResultDisclosure label="Teacher feedback" icon={BookOpenCheck}><StudentResultInsights analysis={insight.analysis} teacherNote={insight.teacherNote} /></ResultDisclosure>}
            {hasPractice && <ResultDisclosure label={practiceInProgress ? 'Practice in progress' : 'Targeted practice'} icon={PencilLine} initiallyOpen={practiceInProgress}>
              <PracticeSetPanel attemptId={attemptId} initialSet={practice} initialSetsUsed={setsUsed} canGenerate={hasMistakes} />
            </ResultDisclosure>}
          </div>}
        </div>
      </details>
      <a className="portal-button portal-button-secondary result-report-download" href={`/api/student/results/${attemptId}/pdf`} download aria-label={`Download PDF report for ${title}`}><Download size={17} aria-hidden="true" /> Download PDF</a>
    </header>
  </article>
}
