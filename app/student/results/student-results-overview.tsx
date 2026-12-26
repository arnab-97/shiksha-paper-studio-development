'use client'

import { Children, useMemo, useState, type ReactNode } from 'react'
import { ChartNoAxesColumnIncreasing, Trophy } from 'lucide-react'

type ReportSummary = { subject: string | null; submittedAt: string | null; score: number; totalMarks: number | null }

function percentOf(report: ReportSummary) {
  return report.totalMarks && report.totalMarks > 0 ? Math.max(0, Math.min(100, Math.round(report.score * 100 / report.totalMarks))) : null
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }) : 'Date not recorded'
}

export function StudentResultsOverview({ reports, children }: { reports: ReportSummary[]; children: ReactNode }) {
  const subjects = useMemo(() => [...new Set(reports.map(report => report.subject).filter((subject): subject is string => Boolean(subject)))].sort(), [reports])
  const [subject, setSubject] = useState('All')
  const rows = reports.map(report => ({ ...report, percent: percentOf(report) }))
  const visibleRows = rows.filter(report => subject === 'All' || report.subject === subject)
  const scored = visibleRows.flatMap(report => report.percent === null ? [] : [report.percent])
  const average = scored.length ? Math.round(scored.reduce((sum, value) => sum + value, 0) / scored.length) : null
  const best = scored.length ? Math.max(...scored) : null
  const trendRows = visibleRows.filter(report => report.percent !== null)
  const points = trendRows.map((report, index) => {
    const x = trendRows.length < 2 ? 50 : 8 + index * (84 / (trendRows.length - 1))
    return `${x},${92 - (report.percent ?? 0) * 0.72}`
  }).join(' ')
  const cards = Children.toArray(children)

  return <>
    <section className="results-overview" aria-label="Assessment results summary">
      <div className="results-metrics">
        <div><span>Total reports</span><strong>{visibleRows.length}</strong></div>
        <div><span>Average score</span><strong>{average === null ? '—' : `${average}%`}</strong></div>
        <div><span>Best score</span><strong>{best === null ? '—' : `${best}%`}</strong></div>
      </div>
      <div className="results-trend">
        <div className="results-trend-heading"><span><ChartNoAxesColumnIncreasing size={16} aria-hidden="true" /> Score trend</span><small>{trendRows.length ? `${trendRows.length} scored reports` : 'Scores will appear here'}</small></div>
        {trendRows.length ? <svg className="results-trend-chart" viewBox="0 0 100 100" role="img" aria-label={`Scores across ${trendRows.length} released reports`} preserveAspectRatio="none">
          <path className="results-trend-grid" d="M8 20H92 M8 48H92 M8 76H92" />
          {trendRows.length > 1 && <polyline className="results-trend-line" points={points} />}
          {trendRows.map((report, index) => {
            const x = trendRows.length < 2 ? 50 : 8 + index * (84 / (trendRows.length - 1))
            const y = 92 - (report.percent ?? 0) * 0.72
            return <circle key={`${report.subject}-${report.submittedAt}-${index}`} className="results-trend-point" cx={x} cy={y} r="2.4"><title>{`${report.subject ?? 'Assessment'} · ${formatDate(report.submittedAt)} · ${report.percent}%`}</title></circle>
          })}
        </svg> : <div className="results-trend-empty"><Trophy size={20} aria-hidden="true" /><span>Your first released result will start the chart.</span></div>}
      </div>
      <div className="results-subject-filters" role="group" aria-label="Filter results by subject">
        {['All', ...subjects].map(option => <button type="button" key={option} aria-pressed={subject === option} onClick={() => setSubject(option)}>{option}</button>)}
      </div>
    </section>
    <div className="result-reports">
      {cards.map((card, index) => subject === 'All' || reports[index]?.subject === subject ? card : null)}
    </div>
  </>
}
