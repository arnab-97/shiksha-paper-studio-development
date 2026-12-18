export type ReadingChapter = { title: string; paragraphs: string[] }
export type ReadingCopy = { workId: string; chapters: ReadingChapter[] }
type ReaderEntry = { slug: string; data: { workId: string; status: string }; body: string }

export function indexReaders(entries: ReaderEntry[]) {
  const readers = new Map<string, ReadingCopy>()
  for (const { slug, data, body } of entries) {
    if (data.status !== 'published') continue
    const [opening, ...sections] = body.replace(/\r\n/g, '\n').split(/^##[ \t]+/m)
    const chapters = sections.map(section => {
      const newline = section.indexOf('\n')
      return {
        title: (newline < 0 ? section : section.slice(0, newline)).trim(),
        paragraphs: newline < 0 ? [] : section.slice(newline + 1).trim().split(/\n[ \t]*\n+/).map(paragraph => paragraph.trim()).filter(Boolean),
      }
    })
    if (opening.trim() || !chapters.length || chapters.some(chapter => !chapter.title || !chapter.paragraphs.length)) continue
    readers.set(slug, { workId: data.workId, chapters })
  }
  return readers
}

export function selectChapter(param: string | string[] | undefined, chapterCount: number) {
  if (typeof param !== 'string' || !/^[1-9]\d{0,4}$/.test(param)) return 1
  return Math.min(Number(param), chapterCount)
}
