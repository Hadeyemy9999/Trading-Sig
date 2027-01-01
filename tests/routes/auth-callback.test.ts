// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const { exchangeCodeForSession } = vi.hoisted(() => ({
  exchangeCodeForSession: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: { exchangeCodeForSession },
  }),
}))

import { GET } from '@/app/auth/callback/route'

describe('GET /auth/callback', () => {
  beforeEach(() => {
    exchangeCodeForSession.mockReset()
  })

  it('redirects to login when the code is missing', async () => {
    const response = await GET(new NextRequest('http://localhost/auth/callback'))
    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost/login?error=link')
    expect(exchangeCodeForSession).not.toHaveBeenCalled()
  })

  it('redirects to login when the code exchange fails', async () => {
    exchangeCodeForSession.mockResolvedValue({ error: { message: 'bad' } })
    const response = await GET(new NextRequest('http://localhost/auth/callback?code=abc&next=/signals'))
    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost/login?error=link')
  })

  it('redirects to a safe next path after a valid exchange', async () => {
    exchangeCodeForSession.mockResolvedValue({ error: null })
    const response = await GET(new NextRequest('http://localhost/auth/callback?code=abc&next=/signals'))
    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost/signals')
  })

  it('rejects an unsafe next path and falls back to watch', async () => {
    exchangeCodeForSession.mockResolvedValue({ error: null })
    const response = await GET(new NextRequest('http://localhost/auth/callback?code=abc&next=//evil.test'))
    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost/watch')
  })

  it('sends a password reset back to the reset page and clears the reset cookie', async () => {
    exchangeCodeForSession.mockResolvedValue({ error: null })
    const request = new NextRequest('http://localhost/auth/callback?code=abc&next=/signals', {
      headers: { cookie: 'bw-reset=1' },
    })
    const response = await GET(request)
    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost/reset-password')
    expect(response.headers.get('set-cookie')).toMatch(/bw-reset=;.*Max-Age=0/i)
  })

  it('clears the reset cookie when the code exchange fails', async () => {
    exchangeCodeForSession.mockResolvedValue({ error: { message: 'bad' } })
    const request = new NextRequest('http://localhost/auth/callback?code=abc', {
      headers: { cookie: 'bw-reset=1' },
    })
    const response = await GET(request)
    expect(response.headers.get('location')).toBe('http://localhost/login?error=link')
    expect(response.headers.get('set-cookie')).toMatch(/bw-reset=;.*Max-Age=0/i)
  })
})
