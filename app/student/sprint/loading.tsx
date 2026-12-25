export default function SprintLoading() {
  return <div className="portal-page field-desk font-sans">
    <main id="student-main" tabIndex={-1} className="portal-container sprint-container" aria-busy="true">
      <div className="sprint-top">
        <p className="sprint-kicker">DAILY SPRINT</p>
        <h1>Preparing today&apos;s 10 MCQs…</h1>
        <p className="sprint-subtitle" role="status">Building your set from the class syllabus, textbooks and past exams. This takes a few extra seconds once a day.</p>
      </div>
      <div className="sprint-card sprint-skeleton" aria-hidden="true"><span /><span /><span /><span /><span /></div>
    </main>
  </div>
}
