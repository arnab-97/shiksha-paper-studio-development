export default function StudentLoading() {
  return (
    <div className="portal-page student-route-loading" role="status" aria-live="polite">
      <span className="sr-only">Opening your student page</span>
      <header className="portal-header" aria-hidden="true">
        <div className="portal-header-inner">
          <div className="student-loading-brand" />
          <div className="student-loading-user" />
          <nav className="student-loading-nav">
            <span /><span /><span /><span />
          </nav>
        </div>
      </header>
      <main className="portal-container student-loading-content" aria-busy="true" aria-hidden="true">
        <div className="student-loading-heading"><span /><span /><span /></div>
        <div className="student-loading-cards"><span /><span /><span /></div>
        <div className="student-loading-panel" />
      </main>
    </div>
  )
}
