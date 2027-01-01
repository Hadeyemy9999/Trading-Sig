import type { User } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'

export const RESET_COOKIE = 'bw-reset'
export const RESET_COOKIE_MAX_AGE = 3600

const SCHEME_PATTERN = /[a-z][a-z0-9+.-]*:/i
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/

export function safeNextPath(value: string | null | undefined): string {
  if (typeof value !== 'string' || value.length === 0) return '/watch'
  if (!value.startsWith('/') || value.startsWith('//')) return '/watch'
  if (value.includes('\\')) return '/watch'
  if (SCHEME_PATTERN.test(value.slice(1))) return '/watch'
  if (CONTROL_CHARACTERS.test(value)) return '/watch'
  return value
}

export async function getCurrentUser(): Promise<User | null> {
  const { createServerSupabaseClient } = await import('@/lib/supabase/server')
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) return null
  return user
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  return user
}
