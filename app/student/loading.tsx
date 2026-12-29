export default function StudentLoading() {
  return (
    <div className="portal-page student-route-loading" role="status">
      <span className="sr-only">Loading Study Desk</span>
      <div className="field-loading-bar" aria-hidden="true"><span className="student-loading-brand" /></div>
      <div className="portal-container student-loading-content" aria-hidden="true">
        <div className="student-loading-panel" />
        <div className="student-loading-grid"><div className="student-loading-panel" /><div className="student-loading-panel" /></div>
      </div>
    </div>
  )
}
