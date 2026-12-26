import { CheckCircle2, Lightbulb } from 'lucide-react'
import type { ResultAnalysis } from '@/lib/result-analysis'

export function StudentResultInsights({ analysis, teacherNote }: { analysis: ResultAnalysis; teacherNote: string | null }) {
  return (
    <section className="student-result-insights" aria-label="Teacher-reviewed learning report">
      <p className="student-insight-summary">{analysis.summary}</p>
      {teacherNote && <blockquote className="student-teacher-note"><strong>Note from your teacher</strong><p>{teacherNote}</p></blockquote>}
      {analysis.strengths.length > 0 && <div className="student-insight-group" data-tone="positive">
        <h4><CheckCircle2 size={16} aria-hidden="true" /> What you did well</h4>
        <ul>{analysis.strengths.map((strength, index) => <li key={`${strength.title}-${index}`}><strong>{strength.title}</strong><p>{strength.detail}</p></li>)}</ul>
      </div>}
      {analysis.improvements.length > 0 && <div className="student-insight-group" data-tone="review">
        <h4><Lightbulb size={16} aria-hidden="true" /> What to work on next</h4>
        <ul>{analysis.improvements.map((item, index) => <li key={`${item.topic}-${index}`}><strong>{item.topic}</strong><p>{item.issue}</p><p className="student-insight-next-step">{item.nextStep}</p></li>)}</ul>
      </div>}
      {analysis.studyPlan.length > 0 && <div className="student-study-plan"><h4>Your next steps</h4><ol>{analysis.studyPlan.map((step, index) => <li key={`${index}-${step}`}>{step}</li>)}</ol></div>}
    </section>
  )
}
