import { notFound, redirect } from 'next/navigation'

export default async function StudentAssessmentPaperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound()
  redirect(`/student/assessments/${id}#exam-paper`)
}
