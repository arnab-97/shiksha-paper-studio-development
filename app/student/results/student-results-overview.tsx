'use client'

import { Children, useMemo, useState, type ReactNode } from 'react'
import { ChartNoAxesColumnIncreasing, Trophy } from 'lucide-react'
import { AnimatedNumber } from '../reward-celebration'

type ReportSummary = { id: string; title: string; subject: string | null; submittedAt: string | null; score: number; totalMarks: number | null }

function percentOf({ totalMarks, score }: ReportSummary) {
  if (totalMarks === null || !Number.isFinite(totalMarks) || totalMarks <= 0 || !Number.isFinite(score) || score < 0 || score > totalMarks) return null
  return score * 100 / totalMarks
}

const reportDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
const displayPercent = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 })
const percentLabel = (value: number) => `${displayPercent.format(value)}%`
const levels = [100, 75, 50, 25, 0]

export function StudentResultsOverview({ reports, children }: { reports: ReportSummary[]; children: ReactNode }) {
  const subjects = useMemo(() => [...new Set(reports.map(report => report.subject).filter((subject): subject is string => Boolean(subject)))].sort(), [reports])
  const [subject, setSubject] = useState<string | null>(null)
  const rows = reports.map(report => ({ ...report, percent: percentOf(report), timestamp: Date.parse(report.submittedAt ?? '') }))
  const matches = (report: ReportSummary) => subject === null || report.subject === subject
  const visibleRows = rows.filter(matches)
  const scored = visibleRows.flatMap(report => report.percent === null ? [] : [report.percent])
  const average = scored.length ? scored.reduce((sum, value) => sum + value, 0) / scored.length : null
  const best = scored.length ? Math.max(...scored) : null
  const trend = visibleRows.flatMap(row => row.percent === null || !Number.isFinite(row.timestamp) ? [] : [{ ...row, percent: row.percent }])
    .sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id))
  const first = trend[0]
  const last = trend[trend.length - 1]
  const points = trend.map((report, index) => ({ ...report, x: trend.length === 1 ? 50 : first.timestamp === last.timestamp ? 100 * index / (trend.length - 1) : 100 * (report.timestamp - first.timestamp) / (last.timestamp - first.timestamp), y: 100 - report.percent }))
  const cards = Children.toArray(children)

  return <>
    <section className="results-overview" aria-label="Assessment results summary">
      <div className="results-subject-filters" role="group" aria-label="Filter results by subject">
        <button type="button" aria-pressed={subject === null} onClick={() => setSubject(null)}>All subjects</button>
        {subjects.map(option => <button type="button" key={option} aria-pressed={subject === option} onClick={() => setSubject(option)}>{option}</button>)}
      </div>
      <p className="sr-only" role="status">{`Showing ${visibleRows.length} of ${reports.length} ${reports.length === 1 ? 'report' : 'reports'}${subject ? ` for ${subject}` : ''}.`}</p>
      <div className="results-metrics">
        <div><span>Total reports</span><strong><AnimatedNumber value={visibleRows.length} /></strong></div>
        <div><span>Average score</span><strong>{average === null ? '—' : <><AnimatedNumber value={average} precision={average % 1 ? 1 : 0} />%</>}</strong></div>
        <div><span>Best score</span><strong>{best === null ? '—' : <><AnimatedNumber value={best} precision={best % 1 ? 1 : 0} />%</>}</strong></div>
      </div>
      <figure className="results-trend results-trend-v2" aria-label="Score trend by submission date">
        <figcaption className="results-trend-heading"><span><ChartNoAxesColumnIncreasing size={18} aria-hidden="true" /> Score trend</span><small>{trend.length ? `${trend.length} dated ${trend.length === 1 ? 'report' : 'reports'}` : 'No dated scores yet'}</small></figcaption>
        {points.length ? <>
          <p className="results-trend-caption">Percentage scored by submission date, oldest to newest.</p>
          <div className="results-plot" aria-hidden="true">
            <div className="results-plot-scale">{levels.map(level => <span key={level}>{level}%</span>)}</div>
            <div className="results-plot-body">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                {levels.map(level => <line key={level} x1="0" x2="100" y1={100 - level} y2={100 - level} className="results-plot-grid" vectorEffect="non-scaling-stroke" />)}
                {points.length > 1 && <polyline className="results-plot-line" points={points.map(({ x, y }) => `${x},${y}`).join(' ')} vectorEffect="non-scaling-stroke" />}
              </svg>
              {points.map(point => <span key={point.id} className="results-plot-dot" title={`${point.title}: ${percentLabel(point.percent)}`} style={{ left: `${point.x}%`, top: `${point.y}%` }} />)}
            </div>
            <div className="results-plot-dates"><span>{reportDate.format(first.timestamp)}</span>{reportDate.format(first.timestamp) !== reportDate.format(last.timestamp) && <span>{reportDate.format(last.timestamp)}</span>}</div>
          </div>
          <details className="results-trend-details"><summary>View plotted scores</summary><ol>{points.map(point => <li key={point.id}><span>{point.title} <small>{reportDate.format(point.timestamp)}</small></span><strong>{percentLabel(point.percent)}</strong></li>)}</ol></details>
        </> : <div className="results-trend-empty"><Trophy size={20} aria-hidden="true" /><span>A released result with a valid score and submission date will start the chart.</span></div>}
      </figure>
    </section>
    <div className="result-reports">
      {cards.map((card, index) => reports[index] && matches(reports[index]) ? card : null)}
    </div>
  </>
}
