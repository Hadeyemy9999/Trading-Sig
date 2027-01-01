import { NextResponse, type NextRequest } from 'next/server'
import { RESET_COOKIE, safeNextPath } from '@/lib/auth'
import { createServerSupabaseClient } from '@/lib/supabase/server'

function loginRedirect(request: NextRequest): NextResponse {
  const response = NextResponse.redirect(new URL('/login?error=link', request.url), 307)
  response.cookies.set(RESET_COOKIE, '', { path: '/', maxAge: 0 })
  return response
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const code = request.nextUrl.searchParams.get('code')
  const next = request.nextUrl.searchParams.get('next')
  const isReset = request.cookies.get(RESET_COOKIE)?.value === '1'

  if (!code) return loginRedirect(request)

  let supabase
  try {
    supabase = await createServerSupabaseClient()
  } catch {
    return loginRedirect(request)
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) return loginRedirect(request)

  // Email links must use the exact allowlisted /auth/callback URL. A short-lived
  // cookie set by the reset request marks where the user should go next.
  const destination = isReset ? '/reset-password' : safeNextPath(next)
  const response = NextResponse.redirect(new URL(destination, request.url), 307)
  if (isReset) response.cookies.set(RESET_COOKIE, '', { path: '/', maxAge: 0 })
  return response
}
