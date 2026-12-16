import { getDocumentProxy, renderPageAsImage } from 'unpdf'
import { getActiveStudentAssessment } from '@/lib/student-assessment-access'

export const runtime = 'nodejs'
const headers = { 'Cache-Control': 'private, no-store' }

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const access = await getActiveStudentAssessment(id)
  if ('error' in access) return Response.json({ error: access.error }, { status: access.status, headers })
  const { admin, assessment } = access
  const prefix = `${assessment.owner_id}/assessment-question-papers/${assessment.id}/`
  const path = assessment.question_pdf_path
  if (!path?.startsWith(prefix) || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.pdf$/.test(path.slice(prefix.length))) {
    return Response.json({ error: 'No original question PDF is attached.' }, { status: 404, headers })
  }
  const page = Number(new URL(request.url).searchParams.get('page') ?? '1')
  if (!Number.isSafeInteger(page) || page < 1) return Response.json({ error: 'Choose a valid page.' }, { status: 400, headers })

  try {
    const { data: file, error } = await admin.storage.from('school-textbooks').download(path)
    if (error || !file || file.size > 25 * 1024 * 1024) return Response.json({ error: 'The original paper could not be read.' }, { status: 502, headers })
    const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()), { maxImageSize: 24_000_000 })
    try {
      if (page > pdf.numPages) return Response.json({ error: 'Page not found.' }, { status: 404, headers })
      const viewport = (await pdf.getPage(page)).getViewport({ scale: 1 })
      const scale = 1900 / Math.max(viewport.width, viewport.height)
      const image = await renderPageAsImage(pdf, page, { scale, format: 'png', canvasImport: () => import('@napi-rs/canvas') })
      return new Response(Uint8Array.from(image), { headers: { ...headers, 'Content-Type': 'image/png', 'X-Paper-Page-Count': String(pdf.numPages) } })
    } finally {
      await pdf.loadingTask.destroy()
    }
  } catch {
    return Response.json({ error: 'The PDF page could not be displayed. You can still use the online questions below.' }, { status: 502, headers })
  }
}
