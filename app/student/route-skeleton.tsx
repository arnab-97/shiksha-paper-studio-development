type SkeletonView = 'workspace' | 'desk' | 'results' | 'resources' | 'community' | 'classmates' | 'profile' | 'storybooks' | 'typing' | 'exam'

const headings: Record<SkeletonView, string> = {
  workspace: 'Loading your study workspace',
  desk: 'Loading your Study Desk',
  results: 'Loading your results',
  resources: 'Loading shared resources',
  community: 'Loading Study Circle',
  classmates: 'Loading the leaderboard',
  profile: 'Loading your profile',
  storybooks: 'Loading Storybook Studio',
  typing: 'Preparing typing practice',
  exam: 'Preparing your assessment',
}

export function StudentRouteSkeleton({ view }: { view: SkeletonView }) {
  const rows = view === 'desk' || view === 'results' || view === 'classmates' ? 4 : 3
  return <div className={`student-route-skeleton student-route-skeleton-${view}`} role="status" aria-label={headings[view]}>
    <span className="sr-only">{headings[view]}</span>
    <div className="student-skeleton-heading"><i /><i /><i /></div>
    <div className="student-skeleton-layout">
      {Array.from({ length: rows }, (_, index) => <div key={index} className="student-skeleton-card" aria-hidden="true">
        <i className="student-skeleton-line student-skeleton-line-short" />
        <i className="student-skeleton-line" />
        <i className="student-skeleton-line student-skeleton-line-medium" />
        {index === 0 && <i className="student-skeleton-panel" />}
      </div>)}
    </div>
  </div>
}
