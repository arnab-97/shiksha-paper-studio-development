import { createServer } from 'node:http'
import { createHmac } from 'node:crypto'
const ids = ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc']
const students = new Map(ids.map((id, i) => [id, { id, full_name: ['Asha Test', 'Ravi Test', 'Inactive Test'][i], class_level: [9, 7, 9][i], is_active: i < 2 }]))
const shelves = new Map()
const secret = 'isolated-local-library-verification-only'
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:3201')
  function json(value, status=200) { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(value)) }
  if (url.pathname === '/fixture/signin') {
    const id = ids[Number(url.searchParams.get('as'))]
    if (!id) return json({}, 404)
    const payload = `${id}.${Math.floor(Date.now() / 1000) + 3600}`
    const key = createHmac('sha256', secret).update('student-session-v1').digest()
    const signature = createHmac('sha256', key).update(payload).digest('base64url')
    res.writeHead(303, { 'set-cookie': `shiksha_student_session=${payload}.${signature}; HttpOnly; Path=/; SameSite=Strict`, location: 'http://localhost:3100/student/library' })
    return res.end()
  }
  if (url.pathname === '/rest/v1/students') {
    const student = students.get(url.searchParams.get('id')?.slice(3))
    return json(student?.is_active ? [student] : [])
  }
  if (url.pathname === '/rest/v1/student_library_bookmarks') {
    const owner = url.searchParams.get('student_id')?.slice(3)
    const filter = url.searchParams.get('work_id')?.match(/^in\.\((.*?)\)$/)?.[1].split(',')
    if (req.method === 'POST') {
      let body = ''
      for await (const chunk of req) body += chunk
      const row = JSON.parse(body)
      if (!students.get(row.student_id)?.is_active) return json({}, 403)
      const shelf = shelves.get(row.student_id) ?? new Set()
      shelf.add(row.work_id)
      shelves.set(row.student_id, shelf)
      return json([], 201)
    }
    if (!students.get(owner)?.is_active) return json({}, 403)
    const shelf = shelves.get(owner) ?? new Set()
    if (req.method === 'DELETE') { for (const id of filter ?? []) shelf.delete(id); return json([]) }
    return json([...shelf].filter(id => !filter || filter.includes(id)).reverse().map(work_id => ({ work_id })))
  }
  return json([], 200)
}).listen(3201, '0.0.0.0', () => console.log('Synthetic student fixture listening on 3201'))
