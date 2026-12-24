export default function RootLoading() {
  return <div role="status" style={{ minHeight: '100dvh', background: 'var(--background)', padding: '32px 24px' }}>
    <span className="sr-only">Opening your workspace</span>
    <div aria-hidden="true" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 1080, margin: '0 auto' }}>
      <div style={{ height: 16, width: 140, borderRadius: 8, background: 'rgba(23,45,43,.08)' }} />
      <div style={{ height: 34, width: 'min(320px, 70%)', borderRadius: 10, background: 'rgba(23,45,43,.1)' }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 13 }}>
        {[0, 1, 2, 3].map(item => <div key={item} style={{ height: 116, borderRadius: 12, background: 'rgba(23,45,43,.07)' }} />)}
      </div>
      <div style={{ height: 240, borderRadius: 12, background: 'rgba(23,45,43,.06)' }} />
    </div>
  </div>
}
