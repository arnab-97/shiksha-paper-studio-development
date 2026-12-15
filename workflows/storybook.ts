import { closeDraft, draftChunk, executeImage, prepareDraft } from '@/lib/storybook-ai'

async function makeImage(id: string, book: string, student: string) {
  'use step'
  await executeImage(id, book, student)
}
makeImage.maxRetries = 0

async function beginDraft(id: string, book: string, student: string) {
  'use step'
  return prepareDraft(id, book, student)
}
beginDraft.maxRetries = 0

async function makeGroup(id: string, book: string, student: string, index: number) {
  'use step'
  return draftChunk(id, book, student, index)
}
makeGroup.maxRetries = 0

async function settleDraft(id: string, book: string, student: string) {
  'use step'
  await closeDraft(id, book, student)
}

export async function runStorybookJob(id: string, book: string, student: string, kind: 'draft' | 'image') {
  'use workflow'
  if (kind === 'image') { await makeImage(id, book, student); return }
  const length = await beginDraft(id, book, student)
  if (!length) return
  try {
    for (let index = 0; index < length; index++) {
      if (!(await makeGroup(id, book, student, index))) break
    }
  } finally { await settleDraft(id, book, student) }
}
