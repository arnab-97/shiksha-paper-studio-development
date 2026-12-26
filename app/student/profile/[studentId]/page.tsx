import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { getActiveCharacterStudent } from '@/lib/student-characters'
import { getClassmate } from '@/lib/student-classmates'
import { ClassmatePublicCard } from '../../classmates/classmate-card'
import { StudentPortalHeader } from '../../student-portal-header'

export const metadata = { title: 'Classmate profile | shiksha.studio', robots: { index: false, follow: false } }

export default async function ClassmateProfilePage({ params }: { params: Promise<{ studentId: string }> }) {
  const viewer = await getActiveCharacterStudent()
  if (!viewer) redirect('/student/login')
  const student = await getClassmate(viewer.id, (await params).studentId)
  if (!student) notFound()
  return <div className="portal-page profile-page">
    <StudentPortalHeader studentName={viewer.full_name} current="classmates" />
    <main id="student-main" tabIndex={-1} className="portal-container profile-container classmate-page">
      <div className="profile-back"><Link href="/student/classmates"><ArrowLeft size={16} aria-hidden="true" /> Back to Classmates</Link></div>
      <ClassmatePublicCard student={student} classLabel={`Class ${viewer.class_level} · Section ${viewer.section}`} />
    </main>
  </div>
}
