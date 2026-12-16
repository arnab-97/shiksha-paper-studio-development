export function questionRuns(text: string) {
  let underline = false
  return text.replace(/(?:<|&lt;)\/?u[\t ]*$/i, '').split(/(<\/?u\s*>|&lt;\/?u\s*&gt;)/gi).flatMap((part, index) => {
    if (index % 2) {
      underline = !part.startsWith('</') && !part.toLowerCase().startsWith('&lt;/')
      return []
    }
    return part ? [{ text: part, underline }] : []
  })
}

export function formatReportQuestion(text: string) {
  if (text.includes('\n')) return text
  const labels = [...text.matchAll(/[ \t]+(\d{1,2})[.)](?=[ \t]+\S)/g)]
  const lineStarts = new Set<number>()
  for (let i = 0; i + 2 < labels.length; i++) {
    const number = Number(labels[i][1])
    if (Number(labels[i + 1][1]) === number + 1 && Number(labels[i + 2][1]) === number + 2) {
      for (const label of labels.slice(i, i + 3)) lineStarts.add(label.index)
    }
  }
  return text.replace(/[ \t]+(?=\d{1,2}[.)][ \t]+\S)/g, (spaces, index: number) => lineStarts.has(index) ? '\n' : spaces)
}
