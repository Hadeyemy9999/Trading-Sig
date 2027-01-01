// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { redirectMock, updateUserMock } = vi.hoisted(() => ({
  redirectMock: vi.fn((path: string): never => {
    throw new Error(`NEXT_REDIRECT:${path}`)
  }),
  updateUserMock: vi.fn(),
}))

vi.mock('next/navigation', () => ({ redirect: redirectMock }))
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: { updateUser: updateUserMock },
  }),
}))

import { updatePassword } from '@/app/reset-password/actions'
import type { ResetPasswordFormState } from '@/app/reset-password/state'

const idle: ResetPasswordFormState = { status: 'idle', message: '' }

function form(fields: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

const valid = { password: 'new-password-123', confirmPassword: 'new-password-123' }

describe('updatePassword', () => {
  beforeEach(() => {
    updateUserMock.mockReset()
    redirectMock.mockClear()
  })

  it('rejects a password shorter than 8 characters', async () => {
    const result = await updatePassword(idle, form({ password: 'short', confirmPassword: 'short' }))
    expect(result).toEqual({ status: 'error', message: 'Use 8 to 72 characters for your password.' })
    expect(updateUserMock).not.toHaveBeenCalled()
    expect(redirectMock).not.toHaveBeenCalled()
  })

  it('rejects a password longer than 72 characters', async () => {
    const long = 'a'.repeat(73)
    const result = await updatePassword(idle, form({ password: long, confirmPassword: long }))
    expect(result.status).toBe('error')
    expect(updateUserMock).not.toHaveBeenCalled()
  })

  it('rejects a confirmation that does not match', async () => {
    const result = await updatePassword(
      idle,
      form({ ...valid, confirmPassword: 'something-else' }),
    )
    expect(result).toEqual({ status: 'error', message: 'The two passwords do not match.' })
    expect(updateUserMock).not.toHaveBeenCalled()
  })

  it('updates the password and sends the user to watch', async () => {
    updateUserMock.mockResolvedValue({ error: null })
    await expect(updatePassword(idle, form(valid))).rejects.toThrow('NEXT_REDIRECT:/watch')
    expect(updateUserMock).toHaveBeenCalledWith({ password: 'new-password-123' })
  })

  it('asks for a different password when Supabase rejects the same one', async () => {
    updateUserMock.mockResolvedValue({ error: { status: 422, code: 'same_password' } })
    const result = await updatePassword(idle, form(valid))
    expect(result).toEqual({
      status: 'error',
      message: 'Choose a password that is different from your current password.',
    })
    expect(redirectMock).not.toHaveBeenCalled()
  })

  it('shows the password rule when Supabase rejects a weak password', async () => {
    updateUserMock.mockResolvedValue({ error: { status: 422, code: 'weak_password' } })
    const result = await updatePassword(idle, form(valid))
    expect(result).toEqual({ status: 'error', message: 'Use 8 to 72 characters for your password.' })
  })

  it('shows the rate-limit message on a 429 response', async () => {
    updateUserMock.mockResolvedValue({ error: { status: 429, code: 'rate_limit' } })
    const result = await updatePassword(idle, form(valid))
    expect(result.status).toBe('error')
    expect(result.message).toMatch(/Too many attempts/)
  })

  it('shows an unavailable message on an unexpected error or a thrown error', async () => {
    updateUserMock.mockResolvedValue({ error: { status: 500 } })
    const first = await updatePassword(idle, form(valid))
    expect(first).toEqual({
      status: 'error',
      message: 'We could not update your password. Try again in a moment.',
    })
    updateUserMock.mockRejectedValue(new Error('network'))
    const second = await updatePassword(idle, form(valid))
    expect(second).toEqual(first)
    expect(redirectMock).not.toHaveBeenCalled()
  })
})
