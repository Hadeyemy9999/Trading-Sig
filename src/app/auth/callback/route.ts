import { NextResponse, type NextRequest } from 'next/server'
import { safeNextPath } from '@/lib/auth'
import { createServerSupabaseClient } from '@/lib/supabase/server'

function loginRedirect(request: NextRequest): NextResponse {
  return NextResponse.redirect(new URL('/login?error=link', request.url), 307)
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const code = request.nextUrl.searchParams.get('code')
  const next = request.nextUrl.searchParams.get('next')

  if (!code) return loginRedirect(request)

  let supabase
  try {
    supabase = await createServerSupabaseClient()
  } catch {
    return loginRedirect(request)
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) return loginRedirect(request)

  return NextResponse.redirect(new URL(safeNextPath(next), request.url), 307)
}
