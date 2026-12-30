import {
  renderSmsMessage,
  renderTelegramMessage,
  type AlertMessageSignal,
} from '@/features/alerts/messages'
import { AlertSendError } from '@/features/alerts/providers'
import { logEvent } from '@/lib/log'

export type ClaimedDelivery = {
  id: string
  signalId: string
  userId: string
  channel: 'telegram' | 'sms'
  attemptCount: number
}

export type DeliveryDestination =
  | { kind: 'telegram'; chatId: string }
  | { kind: 'sms'; phoneE164: string }

export type DeliveryContext = {
  delivery: ClaimedDelivery
  signal: AlertMessageSignal
  destination: DeliveryDestination | null
}

export type DeliveryStore = {
  recoverStale(now: Date): Promise<void>
  claimDue(now: Date, limit: number): Promise<ClaimedDelivery[]>
  loadContext(delivery: ClaimedDelivery): Promise<DeliveryContext>
  markSent(id: string, providerMessageId: string, now: Date): Promise<void>
  markPending(id: string, error: string, nextAttemptAt: Date, now: Date): Promise<void>
  markFailed(id: string, error: string, now: Date): Promise<void>
}

export type DispatchDeps = {
  store: DeliveryStore
  sendTelegram(chatId: string, text: string): Promise<{ messageId: string }>
  sendSms(phoneE164: string, text: string): Promise<{ messageId: string }>
  now: () => Date
}

export type DispatchResult = {
  sent: number
  retried: number
  failed: number
}

export function retryDelayMs(attemptCount: number): number | null {
  switch (attemptCount) {
    case 1:
      return 60_000
    case 2:
      return 300_000
    case 3:
      return 900_000
    case 4:
      return 3_600_000
    default:
      return null
  }
}

function destinationMatches(delivery: ClaimedDelivery, destination: DeliveryDestination | null): boolean {
  if (!destination) return false
  return delivery.channel === 'telegram'
    ? destination.kind === 'telegram'
    : destination.kind === 'sms'
}

export async function dispatchDue(
  deps: DispatchDeps,
  now: Date,
  limit = 50,
): Promise<DispatchResult> {
  await deps.store.recoverStale(now)
  const claimed = await deps.store.claimDue(now, limit)

  let sent = 0
  let retried = 0
  let failed = 0

  for (const delivery of claimed) {
    try {
      let context: DeliveryContext
      try {
        context = await deps.store.loadContext(delivery)
      } catch {
        const failedAt = deps.now()
        await deps.store.markFailed(delivery.id, 'destination_unavailable', failedAt)
        failed += 1
        logEvent('info', 'delivery_result', {
          deliveryId: delivery.id,
          signalId: delivery.signalId,
          channel: delivery.channel,
          attemptCount: delivery.attemptCount,
          outcome: 'failed',
          code: 'destination_unavailable',
        })
        continue
      }

      if (!destinationMatches(delivery, context.destination)) {
        const failedAt = deps.now()
        await deps.store.markFailed(delivery.id, 'channel_unavailable', failedAt)
        failed += 1
        logEvent('info', 'delivery_result', {
          deliveryId: delivery.id,
          signalId: delivery.signalId,
          channel: delivery.channel,
          attemptCount: delivery.attemptCount,
          outcome: 'failed',
          code: 'channel_unavailable',
        })
        continue
      }

      const destination = context.destination
      if (!destination) continue

      let result: { messageId: string }
      try {
        if (destination.kind === 'telegram') {
          result = await deps.sendTelegram(destination.chatId, renderTelegramMessage(context.signal))
        } else {
          result = await deps.sendSms(destination.phoneE164, renderSmsMessage(context.signal))
        }
      } catch (error) {
        const sendError =
          error instanceof AlertSendError
            ? error
            : new AlertSendError('unexpected_send_error', true)
        const attemptNow = deps.now()
        const delay = retryDelayMs(delivery.attemptCount)

        if (sendError.retryable && delay !== null) {
          await deps.store.markPending(
            delivery.id,
            sendError.code,
            new Date(attemptNow.getTime() + delay),
            attemptNow,
          )
          retried += 1
          logEvent('info', 'delivery_result', {
            deliveryId: delivery.id,
            signalId: delivery.signalId,
            channel: delivery.channel,
            attemptCount: delivery.attemptCount,
            outcome: 'retried',
            code: sendError.code,
          })
        } else {
          await deps.store.markFailed(delivery.id, sendError.code, attemptNow)
          failed += 1
          logEvent('info', 'delivery_result', {
            deliveryId: delivery.id,
            signalId: delivery.signalId,
            channel: delivery.channel,
            attemptCount: delivery.attemptCount,
            outcome: 'failed',
            code: sendError.code,
          })
        }
        continue
      }

      const sentAt = deps.now()
      await deps.store.markSent(delivery.id, result.messageId, sentAt)
      sent += 1
      logEvent('info', 'delivery_result', {
        deliveryId: delivery.id,
        signalId: delivery.signalId,
        channel: delivery.channel,
        attemptCount: delivery.attemptCount,
        outcome: 'sent',
        code: null,
      })
    } catch {
      failed += 1
      logEvent('error', 'delivery_mark_failed', {
        deliveryId: delivery.id,
        signalId: delivery.signalId,
        channel: delivery.channel,
        code: 'database_write_failed',
      })
    }
  }

  return { sent, retried, failed }
}
