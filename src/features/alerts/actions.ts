'use server'

import { requireUser } from '@/lib/auth'
import { encryptPii, generateToken, hashOtp, hashToken, safeEqualHex } from '@/lib/crypto'
import { getWebEnv } from '@/lib/env'
import {
  TELEGRAM_LINK_TTL_MS,
  setChannelEnabledSchema,
  smsCodeRequestSchema,
  smsCodeVerifySchema,
  type ActionResult,
  type SetChannelEnabledInput,
} from './action-types'
import { smsCodeMessage } from './messages'
import { createTwilioSender } from './providers'
import {
  SMS_CODE_MAX_ATTEMPTS,
  SMS_CODE_TTL_MS,
  SMS_RATE_WINDOW_MS,
  canRequestSmsCode,
  generateSmsCode,
} from './sms'
import { buildTelegramStartLink } from './telegram'

const SMS_UNAVAILABLE_MESSAGE = 'SMS is not set up yet. Use Telegram for now.'
const SEND_FAILED_MESSAGE = 'We could not send the text. Try again in a moment.'
const DISCONNECT_FAILED_MESSAGE = 'We could not disconnect Telegram. Try again.'
const UPDATE_ALERTS_FAILED_MESSAGE = 'We could not update alerts. Try again.'

async function adminClient() {
  const { createAdminSupabaseClient } = await import('@/lib/supabase/admin')
  return createAdminSupabaseClient()
}

async function optionalUser() {
  try {
    return await requireUser()
  } catch {
    return null
  }
}

function errorResult(code: string, message: string) {
  return { ok: false as const, error: { code, message } }
}

export async function disconnectTelegram(): Promise<ActionResult<{ disconnected: true }>> {
  const user = await requireUser()

  try {
    const admin = await adminClient()
    const { error: deleteError } = await admin
      .from('telegram_links')
      .delete()
      .eq('user_id', user.id)
    if (deleteError) return errorResult('action_failed', DISCONNECT_FAILED_MESSAGE)

    const { error: updateError } = await admin
      .from('alert_preferences')
      .update({ telegram_enabled: false })
      .eq('user_id', user.id)
    if (updateError) return errorResult('action_failed', DISCONNECT_FAILED_MESSAGE)

    return { ok: true, data: { disconnected: true } }
  } catch {
    return errorResult('action_failed', DISCONNECT_FAILED_MESSAGE)
  }
}

export async function setChannelEnabled(
  input: SetChannelEnabledInput,
): Promise<ActionResult<SetChannelEnabledInput>> {
  const user = await requireUser()
  const parsed = setChannelEnabledSchema.safeParse(input)
  if (!parsed.success) {
    return errorResult('invalid_input', 'That channel setting is not valid.')
  }

  const { channel, enabled } = parsed.data

  try {
    const admin = await adminClient()

    if (enabled && channel === 'telegram') {
      const { data: link, error: linkError } = await admin
        .from('telegram_links')
        .select('user_id')
        .eq('user_id', user.id)
        .maybeSingle()
      if (linkError) return errorResult('action_failed', UPDATE_ALERTS_FAILED_MESSAGE)
      if (!link) {
        return errorResult('channel_not_ready', 'Connect Telegram first, then turn alerts on.')
      }
    }

    if (enabled && channel === 'sms') {
      const { data: destination, error: destinationError } = await admin
        .from('sms_destinations')
        .select('user_id')
        .eq('user_id', user.id)
        .maybeSingle()
      if (destinationError) return errorResult('action_failed', UPDATE_ALERTS_FAILED_MESSAGE)
      if (!destination) {
        return errorResult('channel_not_ready', 'Verify your phone first, then turn SMS alerts on.')
      }
    }

    const update =
      channel === 'telegram'
        ? { telegram_enabled: enabled }
        : { sms_enabled: enabled }
    const { error: updateError } = await admin
      .from('alert_preferences')
      .update(update)
      .eq('user_id', user.id)
    if (updateError) return errorResult('action_failed', UPDATE_ALERTS_FAILED_MESSAGE)

    return { ok: true, data: { channel, enabled } }
  } catch {
    return errorResult('action_failed', UPDATE_ALERTS_FAILED_MESSAGE)
  }
}

export async function createTelegramLink(): Promise<ActionResult<{ url: string }>> {
  const user = await optionalUser()
  if (!user) {
    return errorResult('unauthorized', 'Sign in again to connect Telegram.')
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
    return errorResult(
      'unavailable',
      'We could not create the Telegram link. Try again in a moment.',
    )
  }
}

export async function sendSmsCode(
  input: { phone: string },
): Promise<ActionResult<{ last4: string }>> {
  const parsed = smsCodeRequestSchema.safeParse(input)
  if (!parsed.success) {
    return errorResult(
      'invalid_phone',
      'That phone number does not look right. Check it and try again.',
    )
  }

  const user = await optionalUser()
  if (!user) {
    return errorResult('unauthorized', 'Sign in again to continue.')
  }

  try {
    const env = getWebEnv()
    if (!env.twilio) {
      return errorResult('sms_unavailable', SMS_UNAVAILABLE_MESSAGE)
    }

    const admin = await adminClient()
    const now = new Date()
    const windowStart = new Date(now.getTime() - SMS_RATE_WINDOW_MS).toISOString()
    const { count, error: countError } = await admin
      .from('sms_verification_codes')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('created_at', windowStart)

    if (countError) return errorResult('send_failed', SEND_FAILED_MESSAGE)
    if (!canRequestSmsCode(count ?? 0)) {
      return errorResult(
        'rate_limited',
        'You requested too many codes. Wait 15 minutes and try again.',
      )
    }

    const phone = parsed.data.phone
    const last4 = phone.slice(-4)
    const phoneCiphertext = encryptPii(phone, env.piiEncryptionKey)
    const code = generateSmsCode()
    const codeHash = hashOtp(user.id, code)
    const expiresAt = new Date(now.getTime() + SMS_CODE_TTL_MS)

    const { error: insertError } = await admin.from('sms_verification_codes').insert({
      user_id: user.id,
      phone_ciphertext: phoneCiphertext,
      phone_last4: last4,
      code_hash: codeHash,
      expires_at: expiresAt.toISOString(),
      attempts: 0,
      consumed_at: null,
    })
    if (insertError) return errorResult('send_failed', SEND_FAILED_MESSAGE)

    const statusCallbackUrl = new URL('/api/webhooks/twilio/status', env.appUrl).toString()
    const send = createTwilioSender(env.twilio, statusCallbackUrl)

    try {
      await send(phone, smsCodeMessage(code))
    } catch {
      await admin
        .from('sms_verification_codes')
        .update({ consumed_at: new Date().toISOString() })
        .eq('user_id', user.id)
        .eq('code_hash', codeHash)
        .is('consumed_at', null)
      return errorResult('send_failed', SEND_FAILED_MESSAGE)
    }

    return { ok: true, data: { last4 } }
  } catch {
    return errorResult('send_failed', SEND_FAILED_MESSAGE)
  }
}

export async function verifySmsCode(
  input: { code: string },
): Promise<ActionResult<{ last4: string }>> {
  const parsed = smsCodeVerifySchema.safeParse(input)
  if (!parsed.success) {
    return errorResult('invalid_code', 'Enter the 6-digit code from the text message.')
  }

  const user = await optionalUser()
  if (!user) {
    return errorResult('unauthorized', 'Sign in again to continue.')
  }

  try {
    const env = getWebEnv()
    if (!env.twilio) {
      return errorResult('sms_unavailable', SMS_UNAVAILABLE_MESSAGE)
    }

    const admin = await adminClient()
    const { data: codeRow, error: loadError } = await admin
      .from('sms_verification_codes')
      .select(
        'id, user_id, phone_ciphertext, phone_last4, code_hash, expires_at, attempts, consumed_at, created_at',
      )
      .eq('user_id', user.id)
      .is('consumed_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (loadError) {
      return errorResult('sms_unavailable', 'We could not verify the code. Try again in a moment.')
    }
    if (!codeRow) {
      return errorResult('invalid_code', 'Request a new code.')
    }

    const now = new Date()
    if (new Date(codeRow.expires_at).getTime() <= now.getTime()) {
      return errorResult('expired_code', 'That code has expired. Send a new code.')
    }
    if (codeRow.attempts >= SMS_CODE_MAX_ATTEMPTS) {
      return errorResult('too_many_attempts', 'Too many tries. Send a new code.')
    }

    const actualHash = hashOtp(user.id, parsed.data.code)
    if (!safeEqualHex(actualHash, codeRow.code_hash)) {
      const nextAttempts = codeRow.attempts + 1
      await admin
        .from('sms_verification_codes')
        .update({ attempts: nextAttempts })
        .eq('id', codeRow.id)
        .eq('code_hash', codeRow.code_hash)
        .eq('attempts', codeRow.attempts)
        .is('consumed_at', null)

      if (nextAttempts >= SMS_CODE_MAX_ATTEMPTS) {
        return errorResult('too_many_attempts', 'Too many tries. Send a new code.')
      }
      return errorResult('invalid_code', 'That code does not match. Check it and try again.')
    }

    const { data: activated, error: activateError } = await admin.rpc(
      'activate_sms_destination',
      {
        p_code_id: codeRow.id,
        p_user_id: user.id,
        p_phone_ciphertext: codeRow.phone_ciphertext,
        p_phone_last4: codeRow.phone_last4,
        p_now: now.toISOString(),
      },
    )

    if (activateError) {
      return errorResult('sms_unavailable', 'We could not verify the code. Try again in a moment.')
    }
    if (activated !== true) {
      return errorResult('expired_code', 'That code is no longer valid. Request a new code.')
    }

    return { ok: true, data: { last4: codeRow.phone_last4 } }
  } catch {
    return errorResult('sms_unavailable', SMS_UNAVAILABLE_MESSAGE)
  }
}
