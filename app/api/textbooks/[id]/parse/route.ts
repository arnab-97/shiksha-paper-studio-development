import { NextResponse } from 'next/server'
import { getDocumentProxy, renderPageAsImage } from 'unpdf'
import { createClient } from '@/lib/supabase/server'
import { MODEL_IDS, nvidiaChat } from '@/lib/ai/nvidia'

export const maxDuration = 300
const MAX_PAGES = 30
const PAGE_PROMPT = '<predict_bbox><predict_classes><output_markdown><predict_text_in_pic> Extract all readable educational content from this textbook page. Preserve headings, equations, table structure, exercise numbers and page language. Return the extracted content faithfully; do not summarize, answer questions, or add information not printed on the page.'

async function extractPage(imageBytes: Uint8Array, contentType: string) {
  const dataUrl = `data:${contentType};base64,${Buffer.from(imageBytes).toString('base64')}`
  return nvidiaChat({
    model: MODEL_IDS.parser,
    maxTokens: 9000,
    timeoutMs: 110_000,
    messages: [
      { role: 'system', content: 'You are a faithful textbook page transcription service. Transcribe only content visible in the image. Preserve original language and meaningful formatting.' },
      { role: 'user', content: [
        { type: 'text', text: PAGE_PROMPT },
        { type: 'image_url', image_url: { url: dataUrl } },
      ] },
    ],
  })
}

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  if (!process.env.NVIDIA_API_KEY && !process.env.GCP_API_KEY) return NextResponse.json({ error: 'The document parser is not configured.' }, { status: 503 })

  const { data: textbook, error: textbookError } = await supabase.from('textbooks').select('id,title,file_path,file_type,status').eq('id', id).eq('owner_id', user.id).single()
  if (textbookError || !textbook || !textbook.file_path) return NextResponse.json({ error: 'The textbook was not found.' }, { status: 404 })
  const { data: file, error: downloadError } = await supabase.storage.from('school-textbooks').download(textbook.file_path)
  if (downloadError || !file) return NextResponse.json({ error: 'The private source file could not be read.' }, { status: 500 })

  const fileBytes = new Uint8Array(await file.arrayBuffer())
  const extracted: Array<{ page_number: number; extracted_text: string; extraction_status: string }> = []
  let pageCount = 0
  let wasTruncated = false

  try {
    if (textbook.file_type === 'application/pdf') {
      const pdf = await getDocumentProxy(fileBytes)
      pageCount = pdf.numPages
      wasTruncated = pdf.numPages > MAX_PAGES
      const pagesToProcess = Array.from({ length: Math.min(pdf.numPages, MAX_PAGES) }, (_, index) => index + 1)
      const pageTexts = await Promise.all(pagesToProcess.map(async pageNumber => {
        const page = await pdf.getPage(pageNumber)
        const content = await page.getTextContent()
        const text = content.items.map(item => 'str' in item ? `${item.str}${item.hasEOL ? '\n' : ' '}` : '').join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
        return { page_number: pageNumber, text }
      }))
      const textPageMap = pageTexts.filter(page => page.text.length > 40)
      extracted.push(...textPageMap.map(page => ({ page_number: page.page_number, extracted_text: page.text.slice(0, 60_000), extraction_status: 'complete' })))

      const scannedPages = pageTexts.filter(page => page.text.length <= 40).map(page => page.page_number)
      for (let offset = 0; offset < scannedPages.length; offset += 3) {
        const batch = scannedPages.slice(offset, offset + 3)
        const results = await Promise.all(batch.map(async pageNumber => {
          const png = await renderPageAsImage(pdf, pageNumber, { width: 1664, format: 'png', canvasImport: () => import('@napi-rs/canvas') })
          const text = await extractPage(png, 'image/png')
          return { page_number: pageNumber, extracted_text: text.slice(0, 60_000), extraction_status: text.trim() ? 'complete' : 'unreadable' }
        }))
        extracted.push(...results)
      }
    } else if (textbook.file_type === 'image/jpeg' || textbook.file_type === 'image/png') {
      pageCount = 1
      const text = await extractPage(fileBytes, textbook.file_type)
      extracted.push({ page_number: 1, extracted_text: text.slice(0, 60_000), extraction_status: text.trim() ? 'complete' : 'unreadable' })
    } else {
      return NextResponse.json({ error: 'This file type is not supported for extraction.' }, { status: 415 })
    }
  } catch {
    await supabase.from('textbooks').update({ status: 'failed' }).eq('id', textbook.id).eq('owner_id', user.id)
    return NextResponse.json({ error: 'Extraction failed. Check NVIDIA model access and retry; no generated questions were saved.' }, { status: 502 })
  }

  const readablePages = extracted.filter(page => page.extraction_status === 'complete' && page.extracted_text.trim())
  if (!readablePages.length) {
    await supabase.from('textbooks').update({ status: 'failed', page_count: 0 }).eq('id', textbook.id).eq('owner_id', user.id)
    return NextResponse.json({ error: 'No readable pages were found. Try a sharper scan or a text-based PDF.' }, { status: 422 })
  }
  const pagesToSave = extracted.map(page => ({ ...page, textbook_id: textbook.id }))
  const { error: pageSaveError } = await supabase.from('textbook_pages').upsert(pagesToSave, { onConflict: 'textbook_id,page_number' })
  if (pageSaveError) return NextResponse.json({ error: 'Extracted pages could not be saved.' }, { status: 500 })
  const { error: updateError } = await supabase.from('textbooks').update({ status: 'ready', page_count: readablePages.length }).eq('id', textbook.id).eq('owner_id', user.id)
  if (updateError) return NextResponse.json({ error: 'Pages were extracted, but the textbook status could not be updated.' }, { status: 500 })

  return NextResponse.json({ status: 'ready', pageCount, parsedPages: readablePages.length, processedPages: extracted.length, truncated: wasTruncated, limit: MAX_PAGES }, { status: 200 })
}
