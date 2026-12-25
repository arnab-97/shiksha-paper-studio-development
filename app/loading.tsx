export default function RootLoading() {
  return <div className="workspace-loading" role="status" aria-busy="true">
    <span className="sr-only">Opening your workspace</span>
    <div aria-hidden="true" className="workspace-loading-inner">
      <div className="workspace-skeleton workspace-skeleton-overline" />
      <div className="workspace-skeleton workspace-skeleton-title" />
      <div className="workspace-skeleton-grid">{[0, 1, 2, 3].map(item => <div className="workspace-skeleton workspace-skeleton-stat" key={item} />)}</div>
      <div className="workspace-skeleton workspace-skeleton-panel" />
    </div>
  </div>
}
