'use server'

import { redirect } from 'next/navigation'
import { safeNextPath } from '@/lib/auth'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { emailSchema } from '@/lib/validation'
import type { LoginFormState } from './state'

const INVALID_EMAIL_MESSAGE = 'That email address does not look right. Check it and try again.'
const MISSING_PASSWORD_MESSAGE = 'Enter your password.'
const INVALID_CREDENTIALS_MESSAGE = 'That email or password is not correct.'
const UNCONFIRMED_MESSAGE = 'Confirm your email address first, then sign in.'
const RATE_LIMITED_MESSAGE = 'Too many sign-in attempts. Wait a few minutes and try again.'
const UNAVAILABLE_MESSAGE = 'We could not sign you in. Try again in a moment.'

export async function signInWithPassword(
  _previousState: LoginFormState,
  formData: FormData,
): Promise<LoginFormState> {
  const parsedEmail = emailSchema.safeParse(formData.get('email'))
  if (!parsedEmail.success) {
    return { status: 'error', message: INVALID_EMAIL_MESSAGE }
  }

  const password = formData.get('password')
  if (typeof password !== 'string' || password.length === 0) {
    return { status: 'error', message: MISSING_PASSWORD_MESSAGE }
  }

  const rawNext = formData.get('next')
  const next = safeNextPath(typeof rawNext === 'string' ? rawNext : null)

  let authError: { status?: number; code?: string } | null = null
  try {
    const supabase = await createServerSupabaseClient()
    const { error } = await supabase.auth.signInWithPassword({
      email: parsedEmail.data,
      password,
    })
    authError = error
  } catch {
    return { status: 'error', message: UNAVAILABLE_MESSAGE }
  }

  if (authError) {
    if (authError.status === 429) return { status: 'error', message: RATE_LIMITED_MESSAGE }
    if (authError.code === 'email_not_confirmed') {
      return { status: 'error', message: UNCONFIRMED_MESSAGE }
    }
    if (authError.status === 400 || authError.status === 401) {
      return { status: 'error', message: INVALID_CREDENTIALS_MESSAGE }
    }
    return { status: 'error', message: UNAVAILABLE_MESSAGE }
  }

  redirect(next)
}
