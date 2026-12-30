import { createHash, timingSafeEqual } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import {
  TELEGRAM_CHAT_IN_USE_REPLY,
  TELEGRAM_EXPIRED_REPLY,
  TELEGRAM_LINKED_REPLY,
} from '@/features/alerts/messages'
import { sendTelegramMessage } from '@/features/alerts/providers'
import {
  processTelegramUpdate,
  type TelegramUpdate,
  type TelegramUpdateDeps,
} from '@/features/alerts/telegram'
import { getWebEnv } from '@/lib/env'

function secretMatches(provided: string, expected: string): boolean {
  const providedDigest = createHash('sha256').update(provided, 'utf8').digest()
  const expectedDigest = createHash('sha256').update(expected, 'utf8').digest()
  return timingSafeEqual(providedDigest, expectedDigest)
}

async function adminClient() {
  const { createAdminSupabaseClient } = await import('@/lib/supabase/admin')
  return createAdminSupabaseClient()
}

function extractChatId(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null) return null
  const message = (payload as { message?: { chat?: { id?: unknown } } }).message
  const id = message?.chat?.id
  if (typeof id !== 'string' && typeof id !== 'number') return null
  return String(id)
}

function errorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code
    if (typeof code === 'string') return code
  }
  return 'unexpected_error'
}

export async function POST(request: NextRequest) {
  let env
  try {
    env = getWebEnv()
  } catch {
    return new NextResponse(null, { status: 503 })
  }

  const providedSecret = request.headers.get('x-telegram-bot-api-secret-token')
  if (!providedSecret || !secretMatches(providedSecret, env.telegramWebhookSecret)) {
    return new NextResponse(null, { status: 401 })
  }

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return new NextResponse(null, { status: 400 })
  }

  const deps: TelegramUpdateDeps = {
    async claimUpdate(updateId: number): Promise<boolean> {
      const admin = await adminClient()
      const { data, error } = await admin
        .from('webhook_events')
        .upsert(
          { provider: 'telegram', event_id: String(updateId) },
          { onConflict: 'provider,event_id', ignoreDuplicates: true },
        )
        .select('event_id')
      if (error) throw new Error('Failed to claim Telegram update')
      return (data?.length ?? 0) > 0
    },

    async redeem(input): Promise<'linked' | 'invalid' | 'chat_in_use'> {
      const admin = await adminClient()
      const { data, error } = await admin.rpc('redeem_telegram_link', {
        p_token_hash: input.tokenHash,
        p_chat_id: input.chatId,
        p_username: input.username,
        p_now: input.now.toISOString(),
      })
      if (error) throw new Error('Failed to redeem Telegram link')
      if (data === 'linked' || data === 'chat_in_use' || data === 'invalid') return data
      return 'invalid'
    },
  }

  let outcome: 'linked' | 'expired' | 'chat_in_use' | 'ignored'
  try {
    outcome = await processTelegramUpdate(payload as TelegramUpdate, deps, new Date())
  } catch {
    console.error(JSON.stringify({ event: 'telegram_webhook_failed', code: 'processing_error' }))
    return new NextResponse(null, { status: 500 })
  }

  const chatId = extractChatId(payload)
  if (outcome === 'ignored' || chatId === null) {
    return new NextResponse(null, { status: 200 })
  }

  const reply =
    outcome === 'linked'
      ? TELEGRAM_LINKED_REPLY
      : outcome === 'expired'
        ? TELEGRAM_EXPIRED_REPLY
        : TELEGRAM_CHAT_IN_USE_REPLY

  try {
    await sendTelegramMessage(chatId, reply, { token: env.telegramBotToken })
  } catch (error) {
    console.error(
      JSON.stringify({
        event: 'telegram_reply_failed',
        chatId,
        code: errorCode(error),
      }),
    )
  }

  return new NextResponse(null, { status: 200 })
}
