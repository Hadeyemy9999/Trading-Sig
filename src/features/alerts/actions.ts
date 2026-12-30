'use server'

import { requireUser } from '@/lib/auth'
import { generateToken, hashToken } from '@/lib/crypto'
import { getWebEnv } from '@/lib/env'
import { TELEGRAM_LINK_TTL_MS, type ActionResult } from './action-types'
import { buildTelegramStartLink } from './telegram'

async function adminClient() {
  const { createAdminSupabaseClient } = await import('@/lib/supabase/admin')
  return createAdminSupabaseClient()
}

export async function createTelegramLink(): Promise<ActionResult<{ url: string }>> {
  let user
  try {
    user = await requireUser()
  } catch {
    return {
      ok: false,
      error: { code: 'unauthorized', message: 'Sign in again to connect Telegram.' },
    }
  }

  try {
    const env = getWebEnv()
    const admin = await adminClient()
    const token = generateToken()
    const expiresAt = new Date(Date.now() + TELEGRAM_LINK_TTL_MS)

    const { error: deleteError } = await admin
      .from('telegram_link_tokens')
      .delete()
      .eq('user_id', user.id)
      .is('consumed_at', null)
    if (deleteError) throw new Error('Failed to replace Telegram link token')

    const { error: insertError } = await admin.from('telegram_link_tokens').insert({
      token_hash: hashToken(token),
      user_id: user.id,
      expires_at: expiresAt.toISOString(),
      consumed_at: null,
    })
    if (insertError) throw new Error('Failed to create Telegram link token')

    return {
      ok: true,
      data: { url: buildTelegramStartLink(env.telegramBotUsername, token) },
    }
  } catch {
    return {
      ok: false,
      error: {
        code: 'unavailable',
        message: 'We could not create the Telegram link. Try again in a moment.',
      },
    }
  }
}
