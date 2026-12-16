import { join } from 'node:path'
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer'
import type { ResultAnalysis } from './result-analysis'
import { formatReportQuestion, questionRuns } from './question-format'

const fontPath = (path: string) => join(process.cwd(), 'node_modules', path)
const ink = '#142846'
const blue = '#235ab1'
const muted = '#485b74'
const pale = '#edf4fc'
const paper = '#ffffff'

Font.register({ family: 'Result Sans', fonts: [
  { src: fontPath('@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff'), fontWeight: 400 },
  { src: fontPath('@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff'), fontWeight: 700 },
] })
Font.register({ family: 'Result Bengali', src: fontPath('@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-400-normal.woff') })
Font.register({ family: 'Result Devanagari', src: fontPath('@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff') })
Font.register({ family: 'Result Greek', src: fontPath('@fontsource/noto-sans/files/noto-sans-greek-400-normal.woff') })

const styles = StyleSheet.create({
  page: { fontFamily: 'Result Sans', color: ink, backgroundColor: paper, padding: 38, paddingTop: 34, paddingBottom: 60, fontSize: 11 },
  masthead: { color: blue, fontSize: 10, fontWeight: 700, letterSpacing: 1.3, marginBottom: 14 },
  hero: { backgroundColor: ink, borderRadius: 12, padding: 22, marginBottom: 12 },
  kicker: { color: paper, fontSize: 9, fontWeight: 700, letterSpacing: 1.2, marginBottom: 6 },
  title: { color: paper, fontSize: 23, fontWeight: 700, marginBottom: 9 },
  heroMeta: { color: paper, fontSize: 11 },
  summary: { backgroundColor: pale, borderRadius: 9, padding: 16, marginBottom: 10 },
  metrics: { flexDirection: 'row' },
  metricColumn: { width: '50%', paddingRight: 12 },
  metric: { color: blue, fontSize: 23, fontWeight: 700 },
  metricCaption: { color: muted, fontSize: 10, marginBottom: 3 },
  badge: { color: blue, fontSize: 10, fontWeight: 700, marginTop: 11, paddingTop: 8, borderTopColor: paper, borderTopWidth: 1 },
  heading: { color: blue, fontWeight: 700, fontSize: 14, marginTop: 14, marginBottom: 5 },
  label: { fontWeight: 700, marginTop: 7 },
  hint: { color: muted, marginTop: 5 },
  question: { paddingTop: 9, paddingBottom: 10, borderBottomColor: pale, borderBottomWidth: 1 },
  questionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, backgroundColor: pale, borderRadius: 4, paddingVertical: 5, paddingHorizontal: 8 },
  questionNumber: { flexBasis: '44%', color: ink, fontSize: 10, fontWeight: 700 },
  questionMarks: { flexBasis: '54%', textAlign: 'right', color: blue, fontSize: 10, fontWeight: 700 },
  footer: { position: 'absolute', bottom: 22, left: 38, right: 38, borderTopColor: pale, borderTopWidth: 1, paddingTop: 7, flexDirection: 'row', justifyContent: 'space-between', color: muted, fontSize: 9 },
})

function resultText(value: string, formatted = false) {
  return (formatted ? questionRuns(value) : [{ text: value, underline: false }]).flatMap((run, index) =>
    run.text.split(/([\u0980-\u09ff][\u0980-\u09ff\u200c\u200d]*|[\u0900-\u097f][\u0900-\u097f\u200c\u200d]*|[\u0370-\u03ff]+)/u).map((part, i) => {
      if (!part || (i % 2 === 0 && !run.underline)) return part
      const fontFamily = i % 2 === 0 ? undefined : /^[\u0980-\u09ff]/u.test(part) ? 'Result Bengali' : /^[\u0900-\u097f]/u.test(part) ? 'Result Devanagari' : 'Result Greek'
      return <Text key={`${index}-${i}`} style={{ ...(fontFamily && { fontFamily, fontWeight: 400 }), ...(run.underline && { textDecoration: 'underline' }) }}>{part}</Text>
    }),
  )
}

export type StudentResultPdfData = {
  title: string
  subject: string | null
  studentName: string
  submittedOn: string | null
  score: number
  totalMarks: number | null
  analysis: ResultAnalysis | null
  teacherNote: string | null
  questions: Array<{ id: string; text: string; maximum: number; awarded: number | null; feedback: string | null }>
}

export function renderStudentResultPdf(result: StudentResultPdfData) {
  const { analysis } = result
  const percentage = result.totalMarks && result.totalMarks > 0 ? Math.round(100 * result.score / result.totalMarks) : null
  return renderToBuffer(
    <Document title={`${result.title} - Assessment result`} author="Shiksha Paper Studio" language="en">
      <Page size="A4" style={styles.page}>
        <Text style={styles.masthead}>SHIKSHA.STUDIO  /  STUDENT RESULTS</Text>
        <View style={styles.hero} wrap={false}>
          <Text style={styles.kicker}>ASSESSMENT REPORT</Text>
          <Text style={styles.title}>{resultText(result.title)}</Text>
          <Text style={styles.heroMeta}>{resultText([result.studentName, result.subject, result.submittedOn && `Submitted ${result.submittedOn}`].filter(Boolean).join('  /  '))}</Text>
        </View>
        <View style={styles.summary} wrap={false}>
          <View style={styles.metrics}>
            <View style={styles.metricColumn}><Text style={styles.metricCaption}>Marks awarded</Text><Text style={styles.metric}>{result.score}{result.totalMarks !== null ? ` / ${result.totalMarks}` : ''}</Text></View>
            {percentage !== null && <View style={styles.metricColumn}><Text style={styles.metricCaption}>Overall score</Text><Text style={styles.metric}>{percentage}%</Text></View>}
          </View>
          <Text style={styles.badge}>{analysis ? 'Teacher-reviewed report' : 'Released result'}</Text>
        </View>
        {analysis && <>
          <Text style={styles.heading} minPresenceAhead={32}>Learning summary</Text>
          <Text>{resultText(analysis.summary)}</Text>
          {result.teacherNote && <><Text style={styles.label} minPresenceAhead={32}>Note from your teacher</Text><Text>{resultText(result.teacherNote)}</Text></>}
          {analysis.strengths.length > 0 && <Text style={styles.heading} minPresenceAhead={48}>What went well</Text>}
          {analysis.strengths.map((item, i) => <View key={i}><Text style={styles.label} minPresenceAhead={26}>{resultText(item.title)}</Text><Text>{resultText(item.detail)}</Text></View>)}
          {analysis.improvements.length > 0 && <Text style={styles.heading} minPresenceAhead={48}>What to work on next</Text>}
          {analysis.improvements.map((item, i) => <View key={i}><Text style={styles.label} minPresenceAhead={26}>{resultText(item.topic)}</Text><Text>{resultText(item.issue)}</Text><Text style={styles.hint}>{resultText(`Next step: ${item.nextStep}`)}</Text></View>)}
          {analysis.studyPlan.length > 0 && <Text style={styles.heading} minPresenceAhead={30}>Study plan</Text>}
          {analysis.studyPlan.map((step, i) => <Text key={i}>{resultText(`${i + 1}. ${step}`)}</Text>)}
        </>}
        {result.questions.length > 0 && <Text style={styles.heading} minPresenceAhead={52}>Question-by-question marks</Text>}
        {result.questions.map((question, index) => <View key={question.id} style={styles.question}>
          <View style={styles.questionHead} wrap={false} minPresenceAhead={30}><Text style={styles.questionNumber}>Question {index + 1}</Text><Text style={styles.questionMarks}>{question.awarded ?? '—'} / {question.maximum} {Number(question.maximum) === 1 ? 'mark' : 'marks'}</Text></View>
          <Text orphans={2} widows={2}>{resultText(formatReportQuestion(question.text), true)}</Text>
          {question.feedback && <Text style={styles.hint}>{resultText(`Teacher feedback: ${question.feedback}`, true)}</Text>}
        </View>)}
        <View fixed style={styles.footer}><Text>Shiksha Paper Studio  /  Private student report</Text><Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} /></View>
      </Page>
    </Document>,
  )
}
