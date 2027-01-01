'use server'

import { redirect } from 'next/navigation'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import type { ResetPasswordFormState } from './state'

const PASSWORD_LENGTH_MESSAGE = 'Use 8 to 72 characters for your password.'
const MISMATCH_MESSAGE = 'The two passwords do not match.'
const SAME_PASSWORD_MESSAGE = 'Choose a password that is different from your current password.'
const RATE_LIMITED_MESSAGE = 'Too many attempts. Wait a few minutes and try again.'
const UNAVAILABLE_MESSAGE = 'We could not update your password. Try again in a moment.'

export async function updatePassword(
  _previousState: ResetPasswordFormState,
  formData: FormData,
): Promise<ResetPasswordFormState> {
  const password = formData.get('password')
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    return { status: 'error', message: PASSWORD_LENGTH_MESSAGE }
  }

  const confirmPassword = formData.get('confirmPassword')
  if (typeof confirmPassword !== 'string' || confirmPassword !== password) {
    return { status: 'error', message: MISMATCH_MESSAGE }
  }

  let authError: { status?: number; code?: string } | null = null
  try {
    const supabase = await createServerSupabaseClient()
    const { error } = await supabase.auth.updateUser({ password })
    authError = error
  } catch {
    return { status: 'error', message: UNAVAILABLE_MESSAGE }
  }

  if (authError) {
    if (authError.status === 429) return { status: 'error', message: RATE_LIMITED_MESSAGE }
    if (authError.code === 'same_password') {
      return { status: 'error', message: SAME_PASSWORD_MESSAGE }
    }
    if (authError.code === 'weak_password') {
      return { status: 'error', message: PASSWORD_LENGTH_MESSAGE }
    }
    return { status: 'error', message: UNAVAILABLE_MESSAGE }
  }

  redirect('/watch')
}
