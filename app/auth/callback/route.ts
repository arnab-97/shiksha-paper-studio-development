import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const code = searchParams.get('code')
  const next = searchParams.get('next') ?? '/'

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      const destination = new URL(next, origin)
      if (destination.origin !== origin) destination.pathname = '/'
      return NextResponse.redirect(destination)
    }
  }

  return NextResponse.redirect(`${origin}/auth/error`)
}
