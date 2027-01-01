// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { redirectMock, signInWithPasswordMock } = vi.hoisted(() => ({
  redirectMock: vi.fn((path: string): never => {
    throw new Error(`NEXT_REDIRECT:${path}`)
  }),
  signInWithPasswordMock: vi.fn(),
}))

vi.mock('next/navigation', () => ({ redirect: redirectMock }))
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: { signInWithPassword: signInWithPasswordMock },
  }),
}))

import { signInWithPassword as signInAction } from '@/app/login/actions'
import type { LoginFormState } from '@/app/login/state'

const idle: LoginFormState = { status: 'idle', message: '' }

function form(fields: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

describe('signInWithPassword', () => {
  beforeEach(() => {
    signInWithPasswordMock.mockReset()
    redirectMock.mockClear()
  })

  it('rejects an invalid email before calling Supabase', async () => {
    const result = await signInAction(idle, form({ email: 'not-an-email', password: 'secret' }))
    expect(result.status).toBe('error')
    expect(result.message).toMatch(/does not look right/)
    expect(signInWithPasswordMock).not.toHaveBeenCalled()
    expect(redirectMock).not.toHaveBeenCalled()
  })

  it('requires a password', async () => {
    const result = await signInAction(idle, form({ email: 'user@example.com', password: '' }))
    expect(result).toEqual({ status: 'error', message: 'Enter your password.' })
    expect(signInWithPasswordMock).not.toHaveBeenCalled()
  })

  it('signs in with a normalized email and sends the user to watch', async () => {
    signInWithPasswordMock.mockResolvedValue({ error: null })
    await expect(
      signInAction(idle, form({ email: ' User@Example.com ', password: 'secret' })),
    ).rejects.toThrow('NEXT_REDIRECT:/watch')
    expect(signInWithPasswordMock).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'secret',
    })
  })

  it('redirects to a safe next path after sign-in', async () => {
    signInWithPasswordMock.mockResolvedValue({ error: null })
    await expect(
      signInAction(
        idle,
        form({ email: 'user@example.com', password: 'secret', next: '/signals?cursor=12' }),
      ),
    ).rejects.toThrow('NEXT_REDIRECT:/signals?cursor=12')
  })

  it('rejects an unsafe next path and falls back to watch', async () => {
    signInWithPasswordMock.mockResolvedValue({ error: null })
    await expect(
      signInAction(
        idle,
        form({ email: 'user@example.com', password: 'secret', next: '//evil.test' }),
      ),
    ).rejects.toThrow('NEXT_REDIRECT:/watch')
  })

  it('shows a safe message for wrong credentials', async () => {
    signInWithPasswordMock.mockResolvedValue({
      error: { status: 400, code: 'invalid_credentials' },
    })
    const result = await signInAction(idle, form({ email: 'user@example.com', password: 'bad' }))
    expect(result).toEqual({ status: 'error', message: 'That email or password is not correct.' })
    expect(redirectMock).not.toHaveBeenCalled()
  })

  it('tells a user to confirm an unconfirmed email', async () => {
    signInWithPasswordMock.mockResolvedValue({
      error: { status: 400, code: 'email_not_confirmed' },
    })
    const result = await signInAction(idle, form({ email: 'user@example.com', password: 'secret' }))
    expect(result).toEqual({
      status: 'error',
      message: 'Confirm your email address first, then sign in.',
    })
  })

  it('shows the rate-limit message on a 429 response', async () => {
    signInWithPasswordMock.mockResolvedValue({ error: { status: 429, code: 'rate_limit' } })
    const result = await signInAction(idle, form({ email: 'user@example.com', password: 'secret' }))
    expect(result.status).toBe('error')
    expect(result.message).toMatch(/Too many sign-in attempts/)
  })

  it('shows an unavailable message on an unexpected Supabase error', async () => {
    signInWithPasswordMock.mockResolvedValue({ error: { status: 500 } })
    const result = await signInAction(idle, form({ email: 'user@example.com', password: 'secret' }))
    expect(result).toEqual({ status: 'error', message: 'We could not sign you in. Try again in a moment.' })
  })

  it('shows an unavailable message when Supabase throws', async () => {
    signInWithPasswordMock.mockRejectedValue(new Error('network'))
    const result = await signInAction(idle, form({ email: 'user@example.com', password: 'secret' }))
    expect(result).toEqual({ status: 'error', message: 'We could not sign you in. Try again in a moment.' })
    expect(redirectMock).not.toHaveBeenCalled()
  })
})
