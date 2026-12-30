// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const { processTelegramUpdate, sendTelegramMessage } = vi.hoisted(() => ({
  processTelegramUpdate: vi.fn(),
  sendTelegramMessage: vi.fn(),
}))

vi.mock('@/features/alerts/telegram', () => ({ processTelegramUpdate }))
vi.mock('@/features/alerts/providers', () => ({ sendTelegramMessage }))

import { POST } from '@/app/api/webhooks/telegram/route'
import {
  TELEGRAM_CHAT_IN_USE_REPLY,
  TELEGRAM_EXPIRED_REPLY,
  TELEGRAM_LINKED_REPLY,
} from '@/features/alerts/messages'

const BOT_TOKEN = '123456789:abcdefghijklmnopqrstuvwxyz'
const SECRET = 's'.repeat(32)
const PII_KEY = Buffer.alloc(32, 7).toString('base64')

const update = {
  update_id: 1,
  message: {
    chat: { id: 99 },
    from: { username: 'trader' },
    text: '/start token123',
  },
}

function makeRequest(body: unknown = update, secret: string | null = SECRET): NextRequest {
  const headers = new Headers({ 'content-type': 'application/json' })
  if (secret !== null) headers.set('X-Telegram-Bot-Api-Secret-Token', secret)
  return new NextRequest('http://localhost/api/webhooks/telegram', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })
}

describe('POST /api/webhooks/telegram', () => {
  beforeEach(() => {
    vi.stubEnv('APP_URL', 'http://localhost:3000')
    vi.stubEnv('SUPABASE_URL', 'http://127.0.0.1:54321')
    vi.stubEnv('SUPABASE_ANON_KEY', 'anon-key')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-key')
    vi.stubEnv('PII_ENCRYPTION_KEY', PII_KEY)
    vi.stubEnv('TELEGRAM_BOT_TOKEN', BOT_TOKEN)
    vi.stubEnv('TELEGRAM_BOT_USERNAME', 'BellwetherBot')
    vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', SECRET)
    vi.stubEnv('TWILIO_ACCOUNT_SID', '')
    vi.stubEnv('TWILIO_AUTH_TOKEN', '')
    vi.stubEnv('TWILIO_MESSAGING_SERVICE_SID', '')
    processTelegramUpdate.mockReset()
    sendTelegramMessage.mockReset()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it.each([
    ['missing', null],
    ['wrong', 'not-the-secret'],
  ])('returns 401 for a %s secret and never processes the update', async (_label, secret) => {
    const response = await POST(makeRequest(update, secret))

    expect(response.status).toBe(401)
    expect(processTelegramUpdate).not.toHaveBeenCalled()
    expect(sendTelegramMessage).not.toHaveBeenCalled()
  })

  it('returns 200 and sends the linked reply for a linked outcome', async () => {
    processTelegramUpdate.mockResolvedValue('linked')
    sendTelegramMessage.mockResolvedValue({ messageId: '1' })

    const response = await POST(makeRequest())

    expect(response.status).toBe(200)
    expect(processTelegramUpdate).toHaveBeenCalledTimes(1)
    expect(processTelegramUpdate.mock.calls[0]?.[0]).toEqual(update)
    expect(sendTelegramMessage).toHaveBeenCalledWith('99', TELEGRAM_LINKED_REPLY, {
      token: BOT_TOKEN,
    })
  })

  it.each([
    ['expired', TELEGRAM_EXPIRED_REPLY],
    ['chat_in_use', TELEGRAM_CHAT_IN_USE_REPLY],
  ] as const)('sends the %s reply', async (outcome, reply) => {
    processTelegramUpdate.mockResolvedValue(outcome)
    sendTelegramMessage.mockResolvedValue({ messageId: '1' })

    const response = await POST(makeRequest())

    expect(response.status).toBe(200)
    expect(sendTelegramMessage).toHaveBeenCalledWith('99', reply, { token: BOT_TOKEN })
  })

  it('returns 200 and sends nothing for an ignored outcome', async () => {
    processTelegramUpdate.mockResolvedValue('ignored')

    const response = await POST(makeRequest())

    expect(response.status).toBe(200)
    expect(sendTelegramMessage).not.toHaveBeenCalled()
  })

  it('still returns 200 when the reply send fails, without logging secrets', async () => {
    processTelegramUpdate.mockResolvedValue('linked')
    sendTelegramMessage.mockRejectedValue(new Error(`send failed for ${BOT_TOKEN}`))
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const response = await POST(makeRequest())

    expect(response.status).toBe(200)
    expect(errorSpy).toHaveBeenCalled()
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(BOT_TOKEN)
  })

  it('returns 400 for invalid JSON without processing', async () => {
    const request = new NextRequest('http://localhost/api/webhooks/telegram', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'X-Telegram-Bot-Api-Secret-Token': SECRET,
      },
      body: '{not json',
    })

    const response = await POST(request)

    expect(response.status).toBe(400)
    expect(processTelegramUpdate).not.toHaveBeenCalled()
  })
})
