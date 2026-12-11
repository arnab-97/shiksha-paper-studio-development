'use client'

import dynamic from 'next/dynamic'

const StudentStoryCanvas = dynamic(() => import('./student-story-canvas').then(module => module.StudentStoryCanvas), {
  ssr: false,
  loading: () => null,
})

export function StudentStoryScene() {
  return (
    <div className="story-scene" aria-hidden="true">
      <StudentStoryCanvas />
    </div>
  )
}
