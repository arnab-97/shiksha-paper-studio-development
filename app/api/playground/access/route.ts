import { checkPlaygroundAccess, playgroundStudent } from '@/lib/playground/access'

const headers = { 'Cache-Control': 'private, no-store' }

export async function GET() {
  try {
    const actor = await playgroundStudent()
    if (!actor) return Response.json({ error: 'Student sign-in required.' }, { status: 401, headers })
    return Response.json(await checkPlaygroundAccess(actor.id), { headers })
  } catch {
    return Response.json({ error: 'Playground access cannot be verified right now.' }, { status: 503, headers })
  }
}
