// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { AlertSendError, createTwilioSender, sendTelegramMessage } from '@/features/alerts/providers'

const TOKEN = 'test-bot-token'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function fakeFetch(response: Response) {
  return vi.fn<typeof fetch>(async () => response)
}

describe('sendTelegramMessage', () => {
  it('sends plain text and returns the message ID', async () => {
    const fetchImpl = fakeFetch(jsonResponse(200, { ok: true, result: { message_id: 77 } }))

    const result = await sendTelegramMessage('99', 'hello', {
      token: TOKEN,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })

    expect(result).toEqual({ messageId: '77' })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const [url, init] = fetchImpl.mock.calls[0] ?? []
    expect(String(url)).toMatch(/\/sendMessage$/)
    expect(String(url)).toContain(TOKEN)
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>
    expect(body.chat_id).toBe('99')
    expect(body.text).toBe('hello')
    expect(body.disable_web_page_preview).toBe(true)
    expect(body).not.toHaveProperty('parse_mode')
  })

  it.each([429, 502])('marks HTTP %s as retryable', async (status) => {
    const fetchImpl = fakeFetch(jsonResponse(status, { ok: false }))

    const error = await sendTelegramMessage('99', 'hello', {
      token: TOKEN,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    }).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(AlertSendError)
    expect(error).toMatchObject({ retryable: true })
  })

  it('marks HTTP 400 as non-retryable', async () => {
    const fetchImpl = fakeFetch(jsonResponse(400, { ok: false }))

    const error = await sendTelegramMessage('99', 'hello', {
      token: TOKEN,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    }).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(AlertSendError)
    expect(error).toMatchObject({ retryable: false })
  })

  it('marks a fetch rejection as retryable without leaking the token', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error(`network failed for ${TOKEN}`)
    })

    const error = await sendTelegramMessage('99', 'hello', {
      token: TOKEN,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    }).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(AlertSendError)
    expect(error).toMatchObject({ retryable: true })
    expect((error as Error).message).not.toContain(TOKEN)
  })

  it('rejects a 200 response with an invalid body as non-retryable', async () => {
    const fetchImpl = fakeFetch(jsonResponse(200, { ok: true, result: {} }))

    const error = await sendTelegramMessage('99', 'hello', {
      token: TOKEN,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    }).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(AlertSendError)
    expect(error).toMatchObject({ retryable: false })
  })

  it('throws telegram_not_configured without fetching when no token exists', async () => {
    const previous = process.env.TELEGRAM_BOT_TOKEN
    delete process.env.TELEGRAM_BOT_TOKEN
    const fetchImpl = vi.fn(async () => jsonResponse(200, { ok: true, result: { message_id: 1 } }))

    try {
      const error = await sendTelegramMessage('99', 'hello', {
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }).catch((caught: unknown) => caught)

      expect(error).toBeInstanceOf(AlertSendError)
      expect(error).toMatchObject({ code: 'telegram_not_configured', retryable: false })
      expect(fetchImpl).not.toHaveBeenCalled()
    } finally {
      if (previous !== undefined) process.env.TELEGRAM_BOT_TOKEN = previous
      else delete process.env.TELEGRAM_BOT_TOKEN
    }
  })
})

describe('createTwilioSender', () => {
  const config = {
    accountSid: 'AC123',
    authToken: 'twilio-auth-secret',
    messagingServiceSid: 'MG123',
  }
  const callbackUrl = 'http://localhost:3000/api/webhooks/twilio/status'

  it('passes the destination, body, service SID, and callback URL and returns the message ID', async () => {
    const createMessage = vi.fn(async () => ({ sid: 'SM123' }))
    const send = createTwilioSender(config, callbackUrl, createMessage)

    await expect(send('+14155550123', 'hello')).resolves.toEqual({ messageId: 'SM123' })

    expect(createMessage).toHaveBeenCalledWith({
      to: '+14155550123',
      body: 'hello',
      messagingServiceSid: 'MG123',
      statusCallback: callbackUrl,
    })
  })

  it.each([503, 429])('marks a Twilio %s error as retryable without leaking the auth token', async (status) => {
    const createMessage = vi.fn(async () => {
      throw Object.assign(new Error(`provider failed with ${config.authToken}`), { status })
    })
    const send = createTwilioSender(config, callbackUrl, createMessage)

    const error = await send('+14155550123', 'hello').catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(AlertSendError)
    expect(error).toMatchObject({ retryable: true })
    expect((error as Error).message).not.toContain(config.authToken)
  })

  it('marks a Twilio 400 error as non-retryable and an error without a status as retryable', async () => {
    const rejected = createTwilioSender(config, callbackUrl, async () => {
      throw Object.assign(new Error('bad request'), { status: 400 })
    })
    const rejectedError = await rejected('+14155550123', 'hello').catch((caught: unknown) => caught)
    expect(rejectedError).toBeInstanceOf(AlertSendError)
    expect(rejectedError).toMatchObject({ retryable: false })

    const unknown = createTwilioSender(config, callbackUrl, async () => {
      throw new Error('socket closed')
    })
    const unknownError = await unknown('+14155550123', 'hello').catch((caught: unknown) => caught)
    expect(unknownError).toBeInstanceOf(AlertSendError)
    expect(unknownError).toMatchObject({ retryable: true })
  })
})
