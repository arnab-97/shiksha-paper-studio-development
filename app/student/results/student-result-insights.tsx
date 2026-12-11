import { BookOpenCheck, CheckCircle2, Lightbulb } from 'lucide-react'
import type { ResultAnalysis } from '@/lib/result-analysis'

export function StudentResultInsights({ analysis, teacherNote }: { analysis: ResultAnalysis; teacherNote: string | null }) {
  return (
    <section className="student-result-insights" aria-label="Teacher-reviewed learning report">
      <div className="student-insight-heading">
        <span className="insight-icon"><BookOpenCheck size={17} /></span>
        <div><span className="portal-eyebrow">TEACHER-REVIEWED REPORT</span><h3>Your learning review</h3></div>
      </div>
      <p className="student-insight-summary">{analysis.summary}</p>
      {analysis.strengths.length > 0 && <div className="student-insight-group">
        <h4><CheckCircle2 size={15} /> What you did well</h4>
        <ul>{analysis.strengths.map((strength, index) => <li key={`${strength.title}-${index}`}><strong>{strength.title}</strong><p>{strength.detail}</p></li>)}</ul>
      </div>}
      {analysis.improvements.length > 0 && <div className="student-insight-group">
        <h4><Lightbulb size={15} /> What to work on next</h4>
        <ul>{analysis.improvements.map((item, index) => <li key={`${item.topic}-${index}`}><strong>{item.topic}</strong><p>{item.issue}</p><small>{item.nextStep}</small></li>)}</ul>
      </div>}
      {analysis.studyPlan.length > 0 && <div className="student-study-plan"><h4>Your next steps</h4><ol>{analysis.studyPlan.map((step, index) => <li key={`${index}-${step}`}>{step}</li>)}</ol></div>}
      {teacherNote && <blockquote className="student-teacher-note"><span>Note from your teacher</span><p>{teacherNote}</p></blockquote>}
    </section>
  )
}
