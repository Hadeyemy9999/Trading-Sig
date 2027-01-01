'use server'

import { cookies } from 'next/headers'
import { RESET_COOKIE, RESET_COOKIE_MAX_AGE } from '@/lib/auth'
import { getWebEnv } from '@/lib/env'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { emailSchema } from '@/lib/validation'
import type { ForgotPasswordFormState } from './state'

const INVALID_EMAIL_MESSAGE = 'That email address does not look right. Check it and try again.'
const RATE_LIMITED_MESSAGE = 'Too many attempts. Wait a few minutes and try again.'
const UNAVAILABLE_MESSAGE = 'We could not send the reset email. Try again in a moment.'

export async function requestPasswordReset(
  _previousState: ForgotPasswordFormState,
  formData: FormData,
): Promise<ForgotPasswordFormState> {
  const parsedEmail = emailSchema.safeParse(formData.get('email'))
  if (!parsedEmail.success) {
    return { status: 'error', message: INVALID_EMAIL_MESSAGE }
  }

  try {
    const supabase = await createServerSupabaseClient()
    const appUrl = getWebEnv().appUrl
    const { error } = await supabase.auth.resetPasswordForEmail(parsedEmail.data, {
      redirectTo: new URL('/auth/callback', appUrl).toString(),
    })
    if (error) {
      if (error.status === 429) return { status: 'error', message: RATE_LIMITED_MESSAGE }
      return { status: 'error', message: UNAVAILABLE_MESSAGE }
    }

    const cookieStore = await cookies()
    cookieStore.set(RESET_COOKIE, '1', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: RESET_COOKIE_MAX_AGE,
    })
  } catch {
    return { status: 'error', message: UNAVAILABLE_MESSAGE }
  }

  return { status: 'sent', message: 'Check your inbox.' }
}
