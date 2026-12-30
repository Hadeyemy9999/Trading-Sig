import { pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { AlertSendError, createTwilioSender, sendTelegramMessage } from '@/features/alerts/providers'
import { createDerivProvider } from '@/features/market/deriv'
import { ACTIVE_STRATEGY } from '@/features/signals/registry'
import { getWorkerEnv } from '@/lib/env'
import type { Database } from '@/lib/database.types'
import { logEvent } from '@/lib/log'
import { dispatchDue } from './dispatch'
import { nextTickDelay, runTick } from './loop'
import { runScan } from './scan'
import { createSupabaseDeliveryStore, createSupabaseSignalStore } from './supabase-store'

async function main(): Promise<void> {
  let env
  try {
    env = getWorkerEnv()
  } catch {
    logEvent('error', 'worker_config_invalid', { code: 'invalid_env' })
    process.exitCode = 1
    return
  }

  const client = createClient<Database>(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const signalStore = createSupabaseSignalStore(client)
  const deliveryStore = createSupabaseDeliveryStore(client, {
    piiEncryptionKey: env.piiEncryptionKey,
  })
  const market = createDerivProvider()
  const sendTelegram = (chatId: string, text: string) =>
    sendTelegramMessage(chatId, text, { token: env.telegramBotToken })
  const twilioConfig = env.twilio
  const sendSms = twilioConfig
    ? createTwilioSender(
        twilioConfig,
        new URL('/api/webhooks/twilio/status', env.appUrl).toString(),
      )
    : async () => {
        throw new AlertSendError('sms_unavailable', false)
      }

  const scan = async () => {
    const now = new Date()
    const result = await runScan({ strategy: ACTIVE_STRATEGY, market, store: signalStore }, now)
    logEvent('info', 'scan_finished', {
      scanStatus: result.status,
      signalId: result.signalId,
      barOpenTime: result.barOpenTime ? result.barOpenTime.toISOString() : null,
      count: result.signalId ? 1 : 0,
    })
  }

  const dispatch = async () => {
    const now = new Date()
    const result = await dispatchDue(
      { store: deliveryStore, sendTelegram, sendSms, now: () => new Date() },
      now,
    )
    logEvent('info', 'dispatch_finished', {
      sent: result.sent,
      retried: result.retried,
      failed: result.failed,
    })
  }

  if (process.argv.includes('--once')) {
    await runTick({ scan, dispatch, now: new Date() })
    return
  }

  let stopping = false
  let timer: ReturnType<typeof setTimeout> | null = null

  const stop = () => {
    stopping = true
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  }
  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)

  const scheduleNext = () => {
    if (stopping) return
    timer = setTimeout(async () => {
      timer = null
      if (stopping) return
      await runTick({ scan, dispatch, now: new Date() })
      scheduleNext()
    }, nextTickDelay(new Date()))
  }

  scheduleNext()
}

const isEntrypoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href

if (isEntrypoint) {
  void main().catch(() => {
    logEvent('error', 'worker_fatal', { code: 'unexpected_error' })
    process.exitCode = 1
  })
}
