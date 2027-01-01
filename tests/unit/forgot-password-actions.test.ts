// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { resetPasswordForEmailMock, cookieSetMock, cookiesMock } = vi.hoisted(() => ({
  resetPasswordForEmailMock: vi.fn(),
  cookieSetMock: vi.fn(),
  cookiesMock: vi.fn(),
}))

vi.mock('next/headers', () => ({ cookies: cookiesMock }))
vi.mock('@/lib/env', () => ({ getWebEnv: () => ({ appUrl: 'https://app.test' }) }))
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: { resetPasswordForEmail: resetPasswordForEmailMock },
  }),
}))

import { requestPasswordReset } from '@/app/forgot-password/actions'
import type { ForgotPasswordFormState } from '@/app/forgot-password/state'

const idle: ForgotPasswordFormState = { status: 'idle', message: '' }

function form(email: string): FormData {
  const data = new FormData()
  data.set('email', email)
  return data
}

describe('requestPasswordReset', () => {
  beforeEach(() => {
    resetPasswordForEmailMock.mockReset()
    cookieSetMock.mockReset()
    cookiesMock.mockReset()
    cookiesMock.mockResolvedValue({ set: cookieSetMock })
  })

  it('rejects an invalid email before calling Supabase', async () => {
    const result = await requestPasswordReset(idle, form('not-an-email'))
    expect(result.status).toBe('error')
    expect(result.message).toMatch(/does not look right/)
    expect(resetPasswordForEmailMock).not.toHaveBeenCalled()
  })

  it('sends a reset link to the exact callback URL and marks the browser for the reset page', async () => {
    resetPasswordForEmailMock.mockResolvedValue({ error: null })
    const result = await requestPasswordReset(idle, form(' User@Example.com '))
    expect(result).toEqual({ status: 'sent', message: 'Check your inbox.' })
    expect(resetPasswordForEmailMock).toHaveBeenCalledWith('user@example.com', {
      redirectTo: 'https://app.test/auth/callback',
    })
    expect(cookieSetMock).toHaveBeenCalledWith('bw-reset', '1', {
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      path: '/',
      maxAge: 3600,
    })
  })

  it('does not set the reset cookie when Supabase returns an error', async () => {
    resetPasswordForEmailMock.mockResolvedValue({ error: { status: 500 } })
    await requestPasswordReset(idle, form('user@example.com'))
    expect(cookieSetMock).not.toHaveBeenCalled()
  })

  it('shows the rate-limit message on a 429 response', async () => {
    resetPasswordForEmailMock.mockResolvedValue({ error: { status: 429 } })
    const result = await requestPasswordReset(idle, form('user@example.com'))
    expect(result.status).toBe('error')
    expect(result.message).toMatch(/Too many attempts/)
  })

  it('shows an unavailable message on an unexpected Supabase error', async () => {
    resetPasswordForEmailMock.mockResolvedValue({ error: { status: 500 } })
    const result = await requestPasswordReset(idle, form('user@example.com'))
    expect(result).toEqual({
      status: 'error',
      message: 'We could not send the reset email. Try again in a moment.',
    })
  })

  it('shows an unavailable message when Supabase throws', async () => {
    resetPasswordForEmailMock.mockRejectedValue(new Error('network'))
    const result = await requestPasswordReset(idle, form('user@example.com'))
    expect(result).toEqual({
      status: 'error',
      message: 'We could not send the reset email. Try again in a moment.',
    })
  })
})
