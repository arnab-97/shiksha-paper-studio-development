import { redirect } from 'next/navigation'
import { getActiveStoryStudent } from '@/lib/storybook-store'
import { StudentPortalHeader } from '../student-portal-header'
import './storybook.css'

export const metadata = { title: 'Storybook Studio | shiksha.studio', description: 'Start with your own idea, write a private draft, and turn it into an illustrated book to share with your school.', robots: { index: false, follow: false } }
export default async function StorybookLayout({ children }: { children: React.ReactNode }) {
  const student = await getActiveStoryStudent()
  if (!student) redirect('/student/login')
  return <div className="portal-page storybook font-sans"><StudentPortalHeader studentName={student.full_name} current="storybooks" /><main id="student-main" tabIndex={-1} className="portal-container story-container">{children}</main></div>
}
