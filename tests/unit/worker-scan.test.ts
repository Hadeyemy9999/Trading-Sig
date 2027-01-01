import { describe, expect, it, vi } from 'vitest'
import type { MarketDataProvider } from '@/features/market/provider'
import type { Signal, StrategyCandidate, StrategyDefinition } from '@/features/signals/types'
import { runScan, type SignalStore } from '@/features/worker/scan'

const now = new Date('2026-12-29T14:15:00.000Z')

function makeCandidate(instrument: string): StrategyCandidate {
  return {
    instrument,
    timeframe: '1m',
    strategyVersion: 'test-v1',
    barOpenTime: new Date('2026-12-29T14:14:00Z'),
    direction: 'long',
    entryPrice: '1.08542',
    stopPrice: '1.08542',
    targetPrice: '1.08542',
    atr: '0',
  }
}

function makeStrategy(
  instruments: string[] = ['EUR/USD', 'GBP/USD'],
  evaluate?: StrategyDefinition['evaluate'],
): StrategyDefinition {
  return {
    version: 'test-v1',
    label: 'Test crossover',
    timeframe: '1m',
    instruments,
    minBars: 1,
    durationMinutes: 15,
    entryWindowMinutes: 5,
    evaluate:
      evaluate ??
      vi.fn((_bars, instrument) => (instrument === 'EUR/USD' ? makeCandidate('EUR/USD') : null)),
  }
}

function makeStore(overrides: Partial<SignalStore> = {}) {
  const saveSignal = vi.fn(
    async (candidate: StrategyCandidate): Promise<Signal> => ({
      ...candidate,
      id: `sig-${candidate.instrument}`,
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

function makeMarket(bars: Awaited<ReturnType<MarketDataProvider['fetchClosedBars']>> = []) {
  const fetchClosedBars = vi.fn(async () => bars)
  const market: MarketDataProvider = { name: 'fake', fetchClosedBars }
  return { market, fetchClosedBars }
}

describe('runScan', () => {
  it('scans every instrument, saves a crossover signal, enqueues deliveries, and records one run', async () => {
    const store = makeStore()
    const { market, fetchClosedBars } = makeMarket()
    const strategy = makeStrategy()

    const result = await runScan({ strategy, market, store }, now)

    expect(fetchClosedBars).toHaveBeenCalledTimes(2)
    expect(fetchClosedBars).toHaveBeenCalledWith('EUR/USD', '1m', now)
    expect(fetchClosedBars).toHaveBeenCalledWith('GBP/USD', '1m', now)
    expect(store.saveSignal).toHaveBeenCalledTimes(1)
    expect(store.saveSignal).toHaveBeenCalledWith(makeCandidate('EUR/USD'))
    expect(store.enqueueDeliveries).toHaveBeenCalledTimes(1)
    expect(store.enqueueDeliveries).toHaveBeenCalledWith('sig-EUR/USD')
    expect(store.recordScanRun).toHaveBeenCalledTimes(1)
    expect(store.recordScanRun).toHaveBeenCalledWith(
      expect.objectContaining({
        startedAt: now,
        status: 'succeeded',
        signalId: 'sig-EUR/USD',
        barOpenTime: new Date('2026-12-29T14:14:00Z'),
        message: null,
      }),
    )
    expect(result).toEqual({
      status: 'succeeded',
      signals: 1,
      signalIds: ['sig-EUR/USD'],
      failures: 0,
    })
  })

  it('records a succeeded run with no signal when no pair crosses', async () => {
    const store = makeStore()
    const { market } = makeMarket()
    const strategy = makeStrategy(['GBP/USD'])

    const result = await runScan({ strategy, market, store }, now)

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
    expect(result).toEqual({ status: 'succeeded', signals: 0, signalIds: [], failures: 0 })
  })

  it('keeps scanning other pairs when one pair fails and marks the run partial', async () => {
    const store = makeStore()
    const fetchClosedBars = vi.fn(async (instrument: string) => {
      if (instrument === 'GBP/USD') throw new Error('market down with secret-looking text')
      return []
    })
    const market: MarketDataProvider = { name: 'fake', fetchClosedBars }

    const result = await runScan({ strategy: makeStrategy(), market, store }, now)

    expect(store.saveSignal).toHaveBeenCalledTimes(1)
    const recorded = vi.mocked(store.recordScanRun).mock.calls[0]?.[0]
    expect(recorded).toMatchObject({ status: 'succeeded', message: 'partial_failure' })
    expect(JSON.stringify(recorded)).not.toContain('secret-looking text')
    expect(result).toEqual({
      status: 'succeeded',
      signals: 1,
      signalIds: ['sig-EUR/USD'],
      failures: 1,
    })
  })

  it('records market_data_unavailable when every pair fails', async () => {
    const store = makeStore()
    const fetchClosedBars = vi.fn(async () => {
      throw new Error('provider down')
    })
    const market: MarketDataProvider = { name: 'fake', fetchClosedBars }

    const result = await runScan({ strategy: makeStrategy(['EUR/USD']), market, store }, now)

    expect(store.saveSignal).not.toHaveBeenCalled()
    expect(store.recordScanRun).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'failed', message: 'market_data_unavailable' }),
    )
    expect(result).toEqual({ status: 'failed', signals: 0, signalIds: [], failures: 1 })
  })

  it('records enqueue_failed when a saved signal cannot be queued', async () => {
    const store = makeStore({
      enqueueDeliveries: vi.fn(async () => {
        throw new Error('queue down')
      }),
    })
    const { market } = makeMarket()

    const result = await runScan({ strategy: makeStrategy(['EUR/USD']), market, store }, now)

    expect(store.saveSignal).toHaveBeenCalledTimes(1)
    expect(store.recordScanRun).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'failed', message: 'enqueue_failed' }),
    )
    expect(result).toEqual({ status: 'failed', signals: 0, signalIds: [], failures: 1 })
  })

  it('records scan_failed when the strategy or the save throws', async () => {
    const store = makeStore({
      saveSignal: vi.fn(async () => {
        throw new Error('database down')
      }),
    })
    const { market } = makeMarket()

    await runScan({ strategy: makeStrategy(['EUR/USD']), market, store }, now)
    expect(store.recordScanRun).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'failed', message: 'scan_failed' }),
    )

    const evaluate = vi.fn(() => {
      throw new Error('bad bars')
    })
    const throwingStore = makeStore()
    await runScan({ strategy: makeStrategy(['EUR/USD'], evaluate), market, store: throwingStore }, now)
    expect(throwingStore.recordScanRun).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'failed', message: 'scan_failed' }),
    )
  })
})
