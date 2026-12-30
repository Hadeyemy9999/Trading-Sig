'use server'

import { getWebEnv } from '@/lib/env'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { emailSchema } from '@/lib/validation'
import type { LoginFormState } from './state'

const INVALID_EMAIL_MESSAGE = 'That email address does not look right. Check it and try again.'
const RATE_LIMITED_MESSAGE = 'Too many sign-in attempts. Wait a few minutes and try again.'
const UNAVAILABLE_MESSAGE = 'We could not send the sign-in link. Try again in a moment.'

export async function sendMagicLink(
  _previousState: LoginFormState,
  formData: FormData,
): Promise<LoginFormState> {
  const parsedEmail = emailSchema.safeParse(formData.get('email'))
  if (!parsedEmail.success) {
    return { status: 'error', message: INVALID_EMAIL_MESSAGE }
  }

  try {
    const supabase = await createServerSupabaseClient()
    const appUrl = getWebEnv().appUrl
    const { error } = await supabase.auth.signInWithOtp({
      email: parsedEmail.data,
      options: {
        emailRedirectTo: new URL('/auth/callback', appUrl).toString(),
      },
    })

    if (!error) return { status: 'sent', message: 'Check your inbox.' }
    if (error.status === 429) return { status: 'error', message: RATE_LIMITED_MESSAGE }
    return { status: 'error', message: UNAVAILABLE_MESSAGE }
  } catch {
    return { status: 'error', message: UNAVAILABLE_MESSAGE }
  }
}
