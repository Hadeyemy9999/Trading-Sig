import { describe, expect, it, vi } from 'vitest'
import { barsFromRows, flatBars, flatRows } from './fixtures/bars'
import type { MarketDataProvider } from '@/features/market/provider'
import { ACTIVE_STRATEGY } from '@/features/signals/registry'
import type { Signal } from '@/features/signals/types'
import { runScan, type SignalStore } from '@/features/worker/scan'

const now = new Date('2026-12-29T14:15:00.000Z')
const validBars = barsFromRows([...flatRows(54), { high: '103', low: '100', close: '102' }])
const expectedCandidate = ACTIVE_STRATEGY.evaluate(validBars)

function makeStore(overrides: Partial<SignalStore> = {}) {
  const saveSignal = vi.fn(
    async (candidate): Promise<Signal> => ({
      ...candidate,
      id: 'sig-1',
      seq: 1,
      createdAt: now,
    }),
  )
  const enqueueDeliveries = vi.fn(async () => 3)
  const recordScanRun = vi.fn(async () => {})
  return {
    saveSignal,
    enqueueDeliveries,
    recordScanRun,
    ...overrides,
  } satisfies SignalStore
}

function makeMarket(bars: Awaited<ReturnType<MarketDataProvider['fetchClosedBars']>>) {
  const fetchClosedBars = vi.fn(async () => bars)
  const market: MarketDataProvider = { name: 'fake', fetchClosedBars }
  return { market, fetchClosedBars }
}

describe('runScan', () => {
  it('fetches bars, saves a breakout candidate, enqueues deliveries, and records the run', async () => {
    const store = makeStore()
    const { market, fetchClosedBars } = makeMarket(validBars)

    const result = await runScan({ strategy: ACTIVE_STRATEGY, market, store }, now)

    expect(fetchClosedBars).toHaveBeenCalledWith(ACTIVE_STRATEGY.instrument, '1h', now)
    expect(expectedCandidate).not.toBeNull()
    expect(store.saveSignal).toHaveBeenCalledTimes(1)
    expect(store.saveSignal).toHaveBeenCalledWith(expectedCandidate)
    expect(store.enqueueDeliveries).toHaveBeenCalledTimes(1)
    expect(store.enqueueDeliveries).toHaveBeenCalledWith('sig-1')
    expect(store.recordScanRun).toHaveBeenCalledWith(
      expect.objectContaining({
        startedAt: now,
        status: 'succeeded',
        signalId: 'sig-1',
        barOpenTime: expectedCandidate?.barOpenTime,
        message: null,
      }),
    )
    expect(result).toEqual({
      status: 'succeeded',
      signalId: 'sig-1',
      barOpenTime: expectedCandidate?.barOpenTime,
    })
  })

  it('records a succeeded run with no signal when there is no setup', async () => {
    const store = makeStore()
    const { market } = makeMarket(flatBars(55))

    const result = await runScan({ strategy: ACTIVE_STRATEGY, market, store }, now)

    expect(store.saveSignal).not.toHaveBeenCalled()
    expect(store.enqueueDeliveries).not.toHaveBeenCalled()
    expect(store.recordScanRun).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'succeeded',
        signalId: null,
        barOpenTime: null,
        message: null,
      }),
    )
    expect(result).toEqual({ status: 'succeeded', signalId: null, barOpenTime: null })
  })

  it('still enqueues when saveSignal resolves to an existing signal', async () => {
    const existing: Signal = {
      id: 'existing-1',
      seq: 7,
      instrument: 'XAU/USD',
      timeframe: '1h',
      strategyVersion: ACTIVE_STRATEGY.version,
      barOpenTime: new Date('2026-12-29T14:00:00Z'),
      direction: 'long',
      entryPrice: '102',
      stopPrice: '98.89286',
      targetPrice: '108.21429',
      atr: '2.07143',
      createdAt: now,
    }
    const store = makeStore({ saveSignal: vi.fn(async () => existing) })
    const { market } = makeMarket(validBars)

    const result = await runScan({ strategy: ACTIVE_STRATEGY, market, store }, now)

    expect(store.enqueueDeliveries).toHaveBeenCalledTimes(1)
    expect(store.enqueueDeliveries).toHaveBeenCalledWith('existing-1')
    expect(result.signalId).toBe('existing-1')
  })

  it('records market_data_unavailable without leaking the raw error', async () => {
    const store = makeStore()
    const fetchClosedBars = vi.fn(async () => {
      throw new Error('provider down with secret-looking text')
    })
    const market: MarketDataProvider = { name: 'fake', fetchClosedBars }

    const result = await runScan({ strategy: ACTIVE_STRATEGY, market, store }, now)

    expect(store.saveSignal).not.toHaveBeenCalled()
    expect(store.enqueueDeliveries).not.toHaveBeenCalled()
    const recorded = vi.mocked(store.recordScanRun).mock.calls[0]?.[0] as {
      status: string
      message: string | null
    }
    expect(recorded.status).toBe('failed')
    expect(recorded.message).toBe('market_data_unavailable')
    expect(JSON.stringify(recorded)).not.toContain('secret-looking text')
    expect(result).toEqual({ status: 'failed', signalId: null, barOpenTime: null })
  })

  it('records enqueue_failed after a save and keeps the signal ID', async () => {
    const store = makeStore({
      enqueueDeliveries: vi.fn(async () => {
        throw new Error('queue down')
      }),
    })
    const { market } = makeMarket(validBars)

    const result = await runScan({ strategy: ACTIVE_STRATEGY, market, store }, now)

    expect(store.saveSignal).toHaveBeenCalledTimes(1)
    expect(store.recordScanRun).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'failed',
        message: 'enqueue_failed',
        signalId: 'sig-1',
        barOpenTime: expectedCandidate?.barOpenTime,
      }),
    )
    expect(result).toEqual({
      status: 'failed',
      signalId: 'sig-1',
      barOpenTime: expectedCandidate?.barOpenTime,
    })
  })
})
