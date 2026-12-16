import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { briefSchema, guideInput, pagesSchema, snapshotSchema } from './storybook-schema'
import { draftEnvelope, draftMaterial, parseDraftPage } from './storybook-draft-format'

const english = [
  'Rain rattled against the station roof while Mira unwrapped the little brass bell. Her grandfather had told her it would ring only when someone truly needed it. Tonight the fields beyond the platform were dark and the last train had already left. Then a soft rustle came from under the bench beside her.',
  'A fox stepped forward with a piece of blue ribbon tangled around its paw. Mira knelt and spoke as quietly as she could. The fox waited while she loosened the knot, then limped toward the gap in the fence. Behind her, the bell rang once, clear enough to hear above the rain.',
]
const hindi = [
  'बारिश की बूँदें स्टेशन की छत पर बज रही थीं। मीरा ने कपड़े में लिपटी छोटी घंटी निकाली। दादा कहते थे कि यह घंटी तभी बजेगी जब किसी को सच में मदद चाहिए। आखिरी रेल जा चुकी थी और पटरियों के पार खेत अँधेरे में डूबे थे।',
  'बेंच के नीचे से एक लोमड़ी निकली। उसके पैर में नीला फीता उलझा हुआ था। मीरा धीरे से बैठी और बोली कि डरो मत। उसने गाँठ खोली तो लोमड़ी लँगड़ाती हुई बाड़ के रास्ते चली गई। तभी घंटी बजी और उसकी आवाज बारिश के बीच दूर तक गई।',
]
const response = (paragraphs: string[]) => ({ blocks: paragraphs.map(text => ({ kind: 'paragraph', segments: [{ text }] })), continuity: 'Mira freed the fox; the bell rang during the rain.' })

for (const count of [4, 7, 12]) test(`validates ${count} scenes in consecutive pairs and preserves continuity`, () => {
  const brief = briefSchema.parse({ language: 'English', tone: 'gentle', premise: 'A brass bell rings', characters: ['Mira and the fox'], setting: 'Village station', beginning: 'Wait for the train', middle: 'Free the trapped fox', ending: 'Follow the bell home', style: 'Ink wash', cover: 'Mira in the rain', scenes: Array.from({ length: count }, (_, index) => ({ beat: `Beat ${index + 1}`, art: 'Rain over the fields' })) })
  const completed = []
  for (let start = 0; start < count; start += 2) {
    const indices = Array.from({ length: Math.min(2, count - start) }, (_, offset) => start + offset)
    const plan = draftMaterial(brief, indices, completed.map(page => page.continuity), english[1])
    assert.equal(plan.previousBeats.length, start)
    assert.deepEqual(plan.pages.map(page => page.page), indices.map(i => i + 1))
    assert.equal(plan.guide.ending, brief.ending)
    const output = draftEnvelope.parse({ pages: indices.map(() => response(english)) })
    for (const [offset, value] of output.pages.entries()) {
      const result = parseDraftPage(value, randomUUID(), start + offset, 'English')
      assert.ok(result)
      completed.push(result)
    }
  }
  assert.ok(pagesSchema.safeParse(completed.map(item => item.page)).success)
  assert.deepEqual(completed.slice(0, 3).map(item => item.page.placement), ['top', 'left', 'right'])
})

test('enforces prose minimums without counting headings, and rejects markup or unknown presentation', () => {
  const id = randomUUID()
  assert.ok(parseDraftPage(response(hindi), id, 0, 'Hindi'))
  assert.equal(parseDraftPage(response(['A tiny caption.', 'Just a caption.']), id, 0, 'English'), null)
  assert.equal(parseDraftPage(response([english[0], english[0]]), id, 0, 'English'), null)
  assert.equal(parseDraftPage(response([`<div>${english[0]}</div>`, english[1]]), id, 0, 'English'), null)
  assert.equal(parseDraftPage({ ...response(english), style: 'font-family: url(example)' }, id, 0, 'English'), null)
})

test('accepts legacy snapshots and rejects new books or snapshots above twelve pages', () => {
  const page = parseDraftPage(response(english), randomUUID(), 0, 'English')!.page
  const { placement, ...oldPage } = page
  assert.equal(placement, 'top')
  const snapshot = { title: 'The Little Bell', byline: 'Mira N.', cover: null, pages: [oldPage] }
  assert.ok(snapshotSchema.safeParse(snapshot).success)
  assert.ok(snapshotSchema.safeParse({ ...snapshot, typography: 'easy' }).success)
  assert.ok(!snapshotSchema.safeParse({ ...snapshot, pages: Array.from({ length: 13 }, () => ({ ...page, id: randomUUID() })) }).success)
  assert.ok(!guideInput.safeParse({ count: 13, idea: 'A lost bell', language: '', tone: '', style: '' }).success)
})
