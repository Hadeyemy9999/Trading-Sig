'use server'

import { redirect } from 'next/navigation'
import { getWebEnv } from '@/lib/env'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { emailSchema } from '@/lib/validation'
import type { SignupFormState } from './state'

const INVALID_EMAIL_MESSAGE = 'That email address does not look right. Check it and try again.'
const PASSWORD_LENGTH_MESSAGE = 'Use 8 to 72 characters for your password.'
const MISMATCH_MESSAGE = 'The two passwords do not match.'
const ALREADY_EXISTS_MESSAGE = 'An account with this email already exists. Sign in instead.'
const DISABLED_MESSAGE = 'New sign-ups are not available right now.'
const RATE_LIMITED_MESSAGE = 'Too many attempts. Wait a few minutes and try again.'
const UNAVAILABLE_MESSAGE = 'We could not create your account. Try again in a moment.'

export async function signUp(
  _previousState: SignupFormState,
  formData: FormData,
): Promise<SignupFormState> {
  const parsedEmail = emailSchema.safeParse(formData.get('email'))
  if (!parsedEmail.success) {
    return { status: 'error', message: INVALID_EMAIL_MESSAGE }
  }

  const password = formData.get('password')
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    return { status: 'error', message: PASSWORD_LENGTH_MESSAGE }
  }

  const confirmPassword = formData.get('confirmPassword')
  if (typeof confirmPassword !== 'string' || confirmPassword !== password) {
    return { status: 'error', message: MISMATCH_MESSAGE }
  }

  let authError: { status?: number; code?: string } | null = null
  let hasSession = false
  try {
    const supabase = await createServerSupabaseClient()
    const appUrl = getWebEnv().appUrl
    const { data, error } = await supabase.auth.signUp({
      email: parsedEmail.data,
      password,
      options: {
        emailRedirectTo: new URL('/auth/callback', appUrl).toString(),
      },
    })
    authError = error
    hasSession = data.session !== null
  } catch {
    return { status: 'error', message: UNAVAILABLE_MESSAGE }
  }

  if (authError) {
    if (authError.status === 429) return { status: 'error', message: RATE_LIMITED_MESSAGE }
    if (authError.code === 'user_already_exists') {
      return { status: 'error', message: ALREADY_EXISTS_MESSAGE }
    }
    if (authError.code === 'signup_disabled') {
      return { status: 'error', message: DISABLED_MESSAGE }
    }
    if (authError.code === 'weak_password') {
      return { status: 'error', message: PASSWORD_LENGTH_MESSAGE }
    }
    return { status: 'error', message: UNAVAILABLE_MESSAGE }
  }

  if (hasSession) redirect('/watch')

  return { status: 'sent', message: 'Check your inbox.' }
}
