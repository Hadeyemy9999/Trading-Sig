import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  renderSmsMessage,
  renderTelegramMessage,
  type AlertMessageSignal,
} from '@/features/alerts/messages'
import { AlertSendError } from '@/features/alerts/providers'
import {
  dispatchDue,
  retryDelayMs,
  type ClaimedDelivery,
  type DeliveryContext,
  type DeliveryStore,
  type DispatchDeps,
} from '@/features/worker/dispatch'

const now = new Date('2026-12-29T14:16:05.000Z')

const signal: AlertMessageSignal = {
  instrument: 'XAU/USD',
  timeframe: '1h',
  barOpenTime: new Date('2026-12-29T13:00:00Z'),
  direction: 'long',
  entryPrice: '2341.2',
  stopPrice: '2326.8',
  targetPrice: '2370',
}

const telegramDelivery: ClaimedDelivery = {
  id: 'd1',
  signalId: 's1',
  userId: 'u1',
  channel: 'telegram',
  attemptCount: 1,
}

const smsDelivery: ClaimedDelivery = {
  ...telegramDelivery,
  id: 'd2',
  channel: 'sms',
}

function telegramContext(delivery: ClaimedDelivery = telegramDelivery): DeliveryContext {
  return { delivery, signal, destination: { kind: 'telegram', chatId: '99' } }
}

function smsContext(delivery: ClaimedDelivery = smsDelivery): DeliveryContext {
  return { delivery, signal, destination: { kind: 'sms', phoneE164: '+14155550123' } }
}

function makeStore(overrides: Partial<DeliveryStore> = {}) {
  const store = {
    recoverStale: vi.fn(async () => {}),
    claimDue: vi.fn(async () => [telegramDelivery]),
    loadContext: vi.fn(async () => telegramContext()),
    markSent: vi.fn(async () => {}),
    markPending: vi.fn(async () => {}),
    markFailed: vi.fn(async () => {}),
    ...overrides,
  } satisfies DeliveryStore
  return store
}

function makeDeps(store: DeliveryStore, overrides: Partial<DispatchDeps> = {}): DispatchDeps {
  return {
    store,
    sendTelegram: vi.fn(async () => ({ messageId: 'tg-1' })),
    sendSms: vi.fn(async () => ({ messageId: 'sm-1' })),
    now: () => now,
    ...overrides,
  }
}

describe('retryDelayMs', () => {
  it('uses 1, 5, 15, and 60 minute delays for attempts 1 to 4 and none after that', () => {
    expect(retryDelayMs(1)).toBe(60_000)
    expect(retryDelayMs(2)).toBe(300_000)
    expect(retryDelayMs(3)).toBe(900_000)
    expect(retryDelayMs(4)).toBe(3_600_000)
    expect(retryDelayMs(5)).toBeNull()
    expect(retryDelayMs(0)).toBeNull()
  })
})

describe('dispatchDue', () => {
  beforeEach(() => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('sends a Telegram message with the exact template and marks it sent', async () => {
    const store = makeStore()
    const deps = makeDeps(store)

    const result = await dispatchDue(deps, now, 10)

    expect(store.recoverStale).toHaveBeenCalledWith(now)
    expect(store.claimDue).toHaveBeenCalledWith(now, 10)
    expect(deps.sendTelegram).toHaveBeenCalledWith('99', renderTelegramMessage(signal))
    expect(deps.sendSms).not.toHaveBeenCalled()
    expect(store.markSent).toHaveBeenCalledWith('d1', 'tg-1', now)
    expect(result).toEqual({ sent: 1, retried: 0, failed: 0 })
  })

  it('sends an SMS message with the exact template and marks it sent', async () => {
    const store = makeStore({
      claimDue: vi.fn(async () => [smsDelivery]),
      loadContext: vi.fn(async () => smsContext()),
    })
    const deps = makeDeps(store)

    const result = await dispatchDue(deps, now)

    expect(deps.sendSms).toHaveBeenCalledWith('+14155550123', renderSmsMessage(signal))
    expect(deps.sendTelegram).not.toHaveBeenCalled()
    expect(store.markSent).toHaveBeenCalledWith('d2', 'sm-1', now)
    expect(result).toEqual({ sent: 1, retried: 0, failed: 0 })
  })

  it('marks a disabled or missing destination as channel_unavailable without sending', async () => {
    const store = makeStore({
      loadContext: vi.fn(async () => ({ delivery: telegramDelivery, signal, destination: null })),
    })
    const deps = makeDeps(store)

    const result = await dispatchDue(deps, now)

    expect(deps.sendTelegram).not.toHaveBeenCalled()
    expect(deps.sendSms).not.toHaveBeenCalled()
    expect(store.markFailed).toHaveBeenCalledWith('d1', 'channel_unavailable', now)
    expect(store.markPending).not.toHaveBeenCalled()
    expect(result).toEqual({ sent: 0, retried: 0, failed: 1 })
  })

  it('marks a destination with the wrong channel kind as channel_unavailable', async () => {
    const store = makeStore({
      loadContext: vi.fn(async () => ({
        delivery: telegramDelivery,
        signal,
        destination: { kind: 'sms' as const, phoneE164: '+14155550123' },
      })),
    })
    const deps = makeDeps(store)

    const result = await dispatchDue(deps, now)

    expect(deps.sendTelegram).not.toHaveBeenCalled()
    expect(deps.sendSms).not.toHaveBeenCalled()
    expect(store.markFailed).toHaveBeenCalledWith('d1', 'channel_unavailable', now)
    expect(result).toEqual({ sent: 0, retried: 0, failed: 1 })
  })

  it('marks loadContext failures as destination_unavailable and continues the batch', async () => {
    const store = makeStore({
      claimDue: vi.fn(async () => [telegramDelivery, smsDelivery]),
      loadContext: vi
        .fn()
        .mockRejectedValueOnce(new Error('unreadable ciphertext'))
        .mockResolvedValueOnce(smsContext()),
    })
    const deps = makeDeps(store)

    const result = await dispatchDue(deps, now)

    expect(store.markFailed).toHaveBeenCalledWith('d1', 'destination_unavailable', now)
    expect(deps.sendTelegram).not.toHaveBeenCalled()
    expect(deps.sendSms).toHaveBeenCalledWith('+14155550123', renderSmsMessage(signal))
    expect(store.markSent).toHaveBeenCalledWith('d2', 'sm-1', now)
    expect(result).toEqual({ sent: 1, retried: 0, failed: 1 })
  })

  it('schedules a 60-second retry for a retryable error on the first attempt', async () => {
    const store = makeStore()
    const deps = makeDeps(store, {
      sendTelegram: vi.fn(async () => {
        throw new AlertSendError('telegram_http_retryable', true)
      }),
    })

    const result = await dispatchDue(deps, now)

    expect(store.markPending).toHaveBeenCalledWith(
      'd1',
      'telegram_http_retryable',
      new Date(now.getTime() + 60_000),
      now,
    )
    expect(store.markFailed).not.toHaveBeenCalled()
    expect(store.markSent).not.toHaveBeenCalled()
    expect(result).toEqual({ sent: 0, retried: 1, failed: 0 })
  })

  it('marks a retryable error as failed when the attempt count is already five', async () => {
    const delivery = { ...telegramDelivery, attemptCount: 5 }
    const store = makeStore({
      claimDue: vi.fn(async () => [delivery]),
      loadContext: vi.fn(async () => telegramContext(delivery)),
    })
    const deps = makeDeps(store, {
      sendTelegram: vi.fn(async () => {
        throw new AlertSendError('telegram_http_retryable', true)
      }),
    })

    const result = await dispatchDue(deps, now)

    expect(store.markFailed).toHaveBeenCalledWith('d1', 'telegram_http_retryable', now)
    expect(store.markPending).not.toHaveBeenCalled()
    expect(result).toEqual({ sent: 0, retried: 0, failed: 1 })
  })

  it('marks a non-retryable error as failed immediately', async () => {
    const store = makeStore()
    const deps = makeDeps(store, {
      sendTelegram: vi.fn(async () => {
        throw new AlertSendError('telegram_http_rejected', false)
      }),
    })

    const result = await dispatchDue(deps, now)

    expect(store.markFailed).toHaveBeenCalledWith('d1', 'telegram_http_rejected', now)
    expect(store.markPending).not.toHaveBeenCalled()
    expect(result).toEqual({ sent: 0, retried: 0, failed: 1 })
  })

  it('treats an unexpected send error as retryable unexpected_send_error', async () => {
    const store = makeStore()
    const deps = makeDeps(store, {
      sendTelegram: vi.fn(async () => {
        throw new Error('unexpected boom')
      }),
    })

    const result = await dispatchDue(deps, now)

    expect(store.markPending).toHaveBeenCalledWith(
      'd1',
      'unexpected_send_error',
      new Date(now.getTime() + 60_000),
      now,
    )
    expect(store.markFailed).not.toHaveBeenCalled()
    expect(result).toEqual({ sent: 0, retried: 1, failed: 0 })
  })

  it('still recovers stale deliveries first when the queue is empty', async () => {
    const store = makeStore({ claimDue: vi.fn(async () => []) })
    const deps = makeDeps(store)

    const result = await dispatchDue(deps, now)

    expect(result).toEqual({ sent: 0, retried: 0, failed: 0 })
    expect(store.recoverStale).toHaveBeenCalledWith(now)
    expect(store.claimDue).toHaveBeenCalledWith(now, 50)
    expect(vi.mocked(store.recoverStale).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(store.claimDue).mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY,
    )
  })
})
