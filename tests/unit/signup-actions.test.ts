// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { redirectMock, signUpMock } = vi.hoisted(() => ({
  redirectMock: vi.fn((path: string): never => {
    throw new Error(`NEXT_REDIRECT:${path}`)
  }),
  signUpMock: vi.fn(),
}))

vi.mock('next/navigation', () => ({ redirect: redirectMock }))
vi.mock('@/lib/env', () => ({ getWebEnv: () => ({ appUrl: 'https://app.test' }) }))
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: { signUp: signUpMock },
  }),
}))

import { signUp as signUpAction } from '@/app/signup/actions'
import type { SignupFormState } from '@/app/signup/state'

const idle: SignupFormState = { status: 'idle', message: '' }

function form(fields: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

const valid = {
  email: 'New@Example.com',
  password: 'correct-horse-battery',
  confirmPassword: 'correct-horse-battery',
}

describe('signUp', () => {
  beforeEach(() => {
    signUpMock.mockReset()
    redirectMock.mockClear()
  })

  it('rejects an invalid email before calling Supabase', async () => {
    const result = await signUpAction(idle, form({ ...valid, email: 'not-an-email' }))
    expect(result.status).toBe('error')
    expect(result.message).toMatch(/does not look right/)
    expect(signUpMock).not.toHaveBeenCalled()
  })

  it('rejects a password shorter than 8 characters', async () => {
    const result = await signUpAction(
      idle,
      form({ ...valid, password: 'short', confirmPassword: 'short' }),
    )
    expect(result).toEqual({ status: 'error', message: 'Use 8 to 72 characters for your password.' })
    expect(signUpMock).not.toHaveBeenCalled()
  })

  it('rejects a password longer than 72 characters', async () => {
    const long = 'a'.repeat(73)
    const result = await signUpAction(
      idle,
      form({ ...valid, password: long, confirmPassword: long }),
    )
    expect(result.status).toBe('error')
    expect(signUpMock).not.toHaveBeenCalled()
  })

  it('rejects a password confirmation that does not match', async () => {
    const result = await signUpAction(idle, form({ ...valid, confirmPassword: 'something-else' }))
    expect(result).toEqual({ status: 'error', message: 'The two passwords do not match.' })
    expect(signUpMock).not.toHaveBeenCalled()
  })

  it('creates the user with a normalized email and redirects when a session is returned', async () => {
    signUpMock.mockResolvedValue({ data: { session: { access_token: 'token' } }, error: null })
    await expect(signUpAction(idle, form(valid))).rejects.toThrow('NEXT_REDIRECT:/watch')
    expect(signUpMock).toHaveBeenCalledWith({
      email: 'new@example.com',
      password: 'correct-horse-battery',
      options: { emailRedirectTo: 'https://app.test/auth/callback' },
    })
  })

  it('asks the user to confirm the email when no session is returned', async () => {
    signUpMock.mockResolvedValue({ data: { session: null }, error: null })
    const result = await signUpAction(idle, form(valid))
    expect(result).toEqual({ status: 'sent', message: 'Check your inbox.' })
    expect(redirectMock).not.toHaveBeenCalled()
  })

  it('tells an existing user to sign in', async () => {
    signUpMock.mockResolvedValue({
      data: { session: null },
      error: { status: 422, code: 'user_already_exists' },
    })
    const result = await signUpAction(idle, form(valid))
    expect(result).toEqual({
      status: 'error',
      message: 'An account with this email already exists. Sign in instead.',
    })
  })

  it('shows a message when sign-ups are disabled', async () => {
    signUpMock.mockResolvedValue({
      data: { session: null },
      error: { status: 422, code: 'signup_disabled' },
    })
    const result = await signUpAction(idle, form(valid))
    expect(result).toEqual({ status: 'error', message: 'New sign-ups are not available right now.' })
  })

  it('shows the password rule when Supabase rejects a weak password', async () => {
    signUpMock.mockResolvedValue({
      data: { session: null },
      error: { status: 422, code: 'weak_password' },
    })
    const result = await signUpAction(idle, form(valid))
    expect(result).toEqual({ status: 'error', message: 'Use 8 to 72 characters for your password.' })
  })

  it('shows the rate-limit message on a 429 response', async () => {
    signUpMock.mockResolvedValue({
      data: { session: null },
      error: { status: 429, code: 'over_email_send_rate_limit' },
    })
    const result = await signUpAction(idle, form(valid))
    expect(result.status).toBe('error')
    expect(result.message).toMatch(/Too many attempts/)
  })

  it('shows an unavailable message when Supabase throws', async () => {
    signUpMock.mockRejectedValue(new Error('network'))
    const result = await signUpAction(idle, form(valid))
    expect(result).toEqual({
      status: 'error',
      message: 'We could not create your account. Try again in a moment.',
    })
    expect(redirectMock).not.toHaveBeenCalled()
  })
})
