import twilio from 'twilio'
import type { TwilioConfig } from '@/lib/env'

const TELEGRAM_TIMEOUT_MS = 10_000

export class AlertSendError extends Error {
  readonly code: string
  readonly retryable: boolean

  constructor(code: string, retryable: boolean, message = 'Alert delivery failed') {
    super(message)
    this.name = 'AlertSendError'
    this.code = code
    this.retryable = retryable
  }
}

function readStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  const record = error as { status?: unknown; statusCode?: unknown; response?: unknown }
  if (typeof record.status === 'number') return record.status
  if (typeof record.statusCode === 'number') return record.statusCode
  if (typeof record.response === 'object' && record.response !== null) {
    const status = (record.response as { status?: unknown }).status
    if (typeof status === 'number') return status
  }
  return undefined
}

export function toAlertSendError(error: unknown, baseCode = 'provider_error'): AlertSendError {
  if (error instanceof AlertSendError) return error

  const status = readStatus(error)
  if (status === 429 || (status !== undefined && status >= 500)) {
    return new AlertSendError(`${baseCode}_retryable`, true, 'Message delivery failed')
  }
  if (status !== undefined && status >= 400) {
    return new AlertSendError(`${baseCode}_rejected`, false, 'Message delivery failed')
  }
  return new AlertSendError(baseCode, true, 'Message delivery failed')
}

export type TwilioCreateMessage = (input: {
  to: string
  body: string
  messagingServiceSid: string
  statusCallback: string
}) => Promise<{ sid: string }>

export function createTwilioSender(
  config: TwilioConfig,
  statusCallbackUrl: string,
  createMessage?: TwilioCreateMessage,
): (to: string, body: string) => Promise<{ messageId: string }> {
  let client: ReturnType<typeof twilio> | null = null

  const sendMessage: TwilioCreateMessage =
    createMessage ??
    (async (input) => {
      if (!client) client = twilio(config.accountSid, config.authToken)
      const message = await client.messages.create(input)
      return { sid: message.sid }
    })

  return async (to, body) => {
    try {
      const { sid } = await sendMessage({
        to,
        body,
        messagingServiceSid: config.messagingServiceSid,
        statusCallback: statusCallbackUrl,
      })
      return { messageId: sid }
    } catch (error) {
      throw toAlertSendError(error, 'twilio_send')
    }
  }
}

export async function sendTelegramMessage(
  chatId: string,
  text: string,
  options?: { token?: string; fetchImpl?: typeof fetch },
): Promise<{ messageId: string }> {
  const token = options?.token ?? process.env.TELEGRAM_BOT_TOKEN
  if (!token || token.trim().length === 0) {
    throw new AlertSendError('telegram_not_configured', false, 'Telegram is not configured')
  }

  const fetchImpl = options?.fetchImpl ?? fetch
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TELEGRAM_TIMEOUT_MS)

  let response: Response
  try {
    response = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: true,
      }),
      signal: controller.signal,
    })
  } catch {
    throw new AlertSendError('telegram_network', true, 'Telegram message failed')
  } finally {
    clearTimeout(timer)
  }

  if (response.status === 429 || response.status >= 500) {
    throw new AlertSendError('telegram_http_retryable', true, 'Telegram message failed')
  }
  if (!response.ok) {
    throw new AlertSendError('telegram_http_rejected', false, 'Telegram message failed')
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new AlertSendError('telegram_invalid_response', false, 'Telegram message failed')
  }

  const record = typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : null
  const result =
    record && typeof record.result === 'object' && record.result !== null
      ? (record.result as Record<string, unknown>)
      : null
  const messageId = result?.message_id

  if (record?.ok !== true || (typeof messageId !== 'number' && typeof messageId !== 'string')) {
    throw new AlertSendError('telegram_invalid_response', false, 'Telegram message failed')
  }

  return { messageId: String(messageId) }
}
