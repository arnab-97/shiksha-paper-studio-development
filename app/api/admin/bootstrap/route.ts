import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

const ADMIN_EMAIL = 'arnabmanna203@gmail.com'
const responseHeaders = { 'Cache-Control': 'no-store', 'Pragma': 'no-cache' }

function tokenMatches(provided: unknown, expected: string) {
  if (typeof provided !== 'string') return false
  const providedBuffer = Buffer.from(provided)
  const expectedBuffer = Buffer.from(expected)
  return providedBuffer.length === expectedBuffer.length && timingSafeEqual(providedBuffer, expectedBuffer)
}

export async function POST(request: Request) {
  const payload = await request.json().catch(() => null) as { token?: unknown; password?: unknown } | null
  const expectedToken = process.env.ADMIN_BOOTSTRAP_SECRET
  if (!expectedToken || Buffer.byteLength(expectedToken) < 32) {
    return NextResponse.json({ error: 'Secure setup token is not configured yet. Refresh this page after configuring ADMIN_BOOTSTRAP_SECRET.' }, { status: 503, headers: responseHeaders })
  }
  if (!tokenMatches(payload?.token, expectedToken)) {
    return NextResponse.json({ error: 'That setup token does not match the configured value.' }, { status: 401, headers: responseHeaders })
  }

  if (typeof payload?.password !== 'string' || payload.password.length < 12 || payload.password.length > 128) {
    return NextResponse.json({ error: 'Choose a password between 12 and 128 characters.' }, { status: 400, headers: responseHeaders })
  }

  try {
    const admin = createAdminClient()
    const { data, error } = await admin.auth.admin.createUser({
      email: ADMIN_EMAIL,
      password: payload.password,
      email_confirm: true,
      app_metadata: { role: 'admin' },
    })

    if (error || !data.user) {
      return NextResponse.json(
        { error: 'The admin account could not be created. It may already exist; try signing in or request a password reset.' },
        { status: error?.status === 422 ? 409 : 500, headers: responseHeaders },
      )
    }

    return NextResponse.json({ created: true }, { status: 201, headers: responseHeaders })
  } catch {
    return NextResponse.json({ error: 'Admin setup is unavailable. Check the server configuration and try again.' }, { status: 500, headers: responseHeaders })
  }
}
