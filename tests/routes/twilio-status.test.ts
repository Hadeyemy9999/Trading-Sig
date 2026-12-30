// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const { validateRequest, createAdminSupabaseClient } = vi.hoisted(() => ({
  validateRequest: vi.fn(),
  createAdminSupabaseClient: vi.fn(),
}))

vi.mock('twilio', () => ({ default: { validateRequest } }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminSupabaseClient }))

import { POST } from '@/app/api/webhooks/twilio/status/route'

const PII_KEY = Buffer.alloc(32, 7).toString('base64')
const CALLBACK_URL = 'http://localhost:3000/api/webhooks/twilio/status'
const AUTH_TOKEN = 'twilio-auth-token'

const upsertSelect = vi.fn()
const eventsUpsert = vi.fn()
const deliveriesUpdateIn = vi.fn()
const deliveriesUpdateEq = vi.fn()
const deliveriesUpdate = vi.fn()
const from = vi.fn((table: string) => {
  if (table === 'webhook_events') return { upsert: eventsUpsert }
  if (table === 'deliveries') return { update: deliveriesUpdate }
  throw new Error(`Unexpected table ${table}`)
})

function makeRequest(
  fields: Record<string, string>,
  signature: string | null = 'valid-signature',
): NextRequest {
  const headers = new Headers({ 'content-type': 'application/x-www-form-urlencoded' })
  if (signature !== null) headers.set('X-Twilio-Signature', signature)
  return new NextRequest('http://localhost/api/webhooks/twilio/status', {
    method: 'POST',
    headers,
    body: new URLSearchParams(fields).toString(),
  })
}

describe('POST /api/webhooks/twilio/status', () => {
  beforeEach(() => {
    vi.stubEnv('APP_URL', 'http://localhost:3000')
    vi.stubEnv('SUPABASE_URL', 'http://127.0.0.1:54321')
    vi.stubEnv('SUPABASE_ANON_KEY', 'anon-key')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-key')
    vi.stubEnv('PII_ENCRYPTION_KEY', PII_KEY)
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '123456789:abcdefghijklmnopqrstuvwxyz')
    vi.stubEnv('TELEGRAM_BOT_USERNAME', 'BellwetherBot')
    vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', 's'.repeat(32))
    vi.stubEnv('TWILIO_ACCOUNT_SID', 'AC123')
    vi.stubEnv('TWILIO_AUTH_TOKEN', AUTH_TOKEN)
    vi.stubEnv('TWILIO_MESSAGING_SERVICE_SID', 'MG123')

    validateRequest.mockReset()
    validateRequest.mockReturnValue(true)
    createAdminSupabaseClient.mockReset()
    createAdminSupabaseClient.mockReturnValue({ from })
    from.mockClear()
    eventsUpsert.mockReset()
    eventsUpsert.mockReturnValue({ select: upsertSelect })
    upsertSelect.mockReset()
    deliveriesUpdate.mockReset()
    deliveriesUpdate.mockReturnValue({ eq: deliveriesUpdateEq })
    deliveriesUpdateEq.mockReset()
    deliveriesUpdateEq.mockReturnValue({ in: deliveriesUpdateIn })
    deliveriesUpdateIn.mockReset()
    deliveriesUpdateIn.mockResolvedValue({ error: null })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('returns 403 for an invalid signature and does no database work', async () => {
    validateRequest.mockReturnValue(false)

    const response = await POST(
      makeRequest({ MessageSid: 'SM123', MessageStatus: 'delivered' }),
    )

    expect(response.status).toBe(403)
    expect(createAdminSupabaseClient).not.toHaveBeenCalled()
    expect(eventsUpsert).not.toHaveBeenCalled()
    expect(deliveriesUpdate).not.toHaveBeenCalled()
  })

  const missingFieldCases: Array<Record<string, string>> = [
    { MessageStatus: 'delivered' },
    { MessageSid: 'SM123' },
    { MessageSid: 'SM123', MessageStatus: '' },
  ]

  it.each(missingFieldCases)('returns 400 when a required field is missing: %o', async (fields) => {
    const response = await POST(makeRequest(fields))

    expect(response.status).toBe(400)
    expect(eventsUpsert).not.toHaveBeenCalled()
    expect(deliveriesUpdate).not.toHaveBeenCalled()
  })

  it('records a new delivered event and updates the delivery', async () => {
    upsertSelect.mockResolvedValue({ data: [{ event_id: 'SM123:delivered' }], error: null })

    const response = await POST(
      makeRequest(
        { MessageSid: 'SM123', MessageStatus: 'delivered' },
        'the-signature',
      ),
    )

    expect(response.status).toBe(204)
    expect(validateRequest).toHaveBeenCalledWith(
      AUTH_TOKEN,
      'the-signature',
      CALLBACK_URL,
      expect.objectContaining({ MessageSid: 'SM123', MessageStatus: 'delivered' }),
    )
    expect(eventsUpsert).toHaveBeenCalledWith(
      { provider: 'twilio', event_id: 'SM123:delivered' },
      { onConflict: 'provider,event_id', ignoreDuplicates: true },
    )
    expect(deliveriesUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'delivered',
        updated_at: expect.any(String),
      }),
    )
    expect(deliveriesUpdateEq).toHaveBeenCalledWith('provider_message_id', 'SM123')
    expect(deliveriesUpdateIn).toHaveBeenCalledWith('status', ['sent', 'delivered'])
  })

  it('handles the same event ID twice without a second update', async () => {
    upsertSelect
      .mockResolvedValueOnce({ data: [{ event_id: 'SM123:delivered' }], error: null })
      .mockResolvedValueOnce({ data: [], error: null })

    const first = await POST(makeRequest({ MessageSid: 'SM123', MessageStatus: 'delivered' }))
    const second = await POST(makeRequest({ MessageSid: 'SM123', MessageStatus: 'delivered' }))

    expect(first.status).toBe(204)
    expect(second.status).toBe(204)
    expect(eventsUpsert).toHaveBeenCalledTimes(2)
    expect(deliveriesUpdate).toHaveBeenCalledTimes(1)
  })

  it('records a queued event and ignores it without a status update', async () => {
    upsertSelect.mockResolvedValue({ data: [{ event_id: 'SM123:queued' }], error: null })

    const response = await POST(makeRequest({ MessageSid: 'SM123', MessageStatus: 'queued' }))

    expect(response.status).toBe(204)
    expect(eventsUpsert).toHaveBeenCalledWith(
      { provider: 'twilio', event_id: 'SM123:queued' },
      { onConflict: 'provider,event_id', ignoreDuplicates: true },
    )
    expect(deliveriesUpdate).not.toHaveBeenCalled()
  })

  it('stores only a safe Twilio error code for a failed callback', async () => {
    upsertSelect.mockResolvedValue({ data: [{ event_id: 'SM123:failed' }], error: null })

    const response = await POST(
      makeRequest({ MessageSid: 'SM123', MessageStatus: 'failed', ErrorCode: '30003' }),
    )

    expect(response.status).toBe(204)
    expect(deliveriesUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'failed',
        last_error: 'twilio:30003',
      }),
    )
    expect(deliveriesUpdateIn).toHaveBeenCalledWith('status', ['sent'])
  })

  it('returns 503 without details when Twilio is not configured', async () => {
    vi.stubEnv('TWILIO_ACCOUNT_SID', '')
    vi.stubEnv('TWILIO_AUTH_TOKEN', '')
    vi.stubEnv('TWILIO_MESSAGING_SERVICE_SID', '')

    const response = await POST(
      makeRequest(
        { MessageSid: 'SM123', MessageStatus: 'delivered' },
        'the-signature',
      ),
    )

    expect(response.status).toBe(503)
    expect(validateRequest).not.toHaveBeenCalled()
    expect(eventsUpsert).not.toHaveBeenCalled()
  })
})
