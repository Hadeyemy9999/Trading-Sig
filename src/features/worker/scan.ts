import type { MarketDataProvider } from '@/features/market/provider'
import type { Signal, StrategyCandidate, StrategyDefinition } from '@/features/signals/types'

export type ScanRunInput = {
  startedAt: Date
  finishedAt: Date
  status: 'succeeded' | 'failed'
  barOpenTime: Date | null
  signalId: string | null
  message: string | null
}

export type SignalStore = {
  saveSignal(candidate: StrategyCandidate): Promise<Signal>
  enqueueDeliveries(signalId: string): Promise<number>
  recordScanRun(input: ScanRunInput): Promise<void>
}

export type ScanDeps = {
  strategy: StrategyDefinition
  market: MarketDataProvider
  store: SignalStore
}

export type ScanResult = {
  status: 'succeeded' | 'failed'
  signalId: string | null
  barOpenTime: Date | null
}

export async function runScan(deps: ScanDeps, now: Date): Promise<ScanResult> {
  const startedAt = new Date(now.getTime())

  const fail = async (
    message: string,
    signalId: string | null,
    barOpenTime: Date | null,
  ): Promise<ScanResult> => {
    await deps.store.recordScanRun({
      startedAt,
      finishedAt: new Date(),
      status: 'failed',
      barOpenTime,
      signalId,
      message,
    })
    return { status: 'failed', signalId, barOpenTime }
  }

  let bars
  try {
    bars = await deps.market.fetchClosedBars(deps.strategy.instrument, deps.strategy.timeframe, now)
  } catch {
    return fail('market_data_unavailable', null, null)
  }

  let candidate: StrategyCandidate | null
  try {
    candidate = deps.strategy.evaluate(bars)
  } catch {
    return fail('scan_failed', null, null)
  }

  let signalId: string | null = null
  let barOpenTime: Date | null = null

  if (candidate) {
    barOpenTime = candidate.barOpenTime

    let signal: Signal
    try {
      signal = await deps.store.saveSignal(candidate)
    } catch {
      return fail('scan_failed', null, barOpenTime)
    }

    signalId = signal.id
    try {
      await deps.store.enqueueDeliveries(signal.id)
    } catch {
      return fail('enqueue_failed', signalId, barOpenTime)
    }
  }

  await deps.store.recordScanRun({
    startedAt,
    finishedAt: new Date(),
    status: 'succeeded',
    barOpenTime,
    signalId,
    message: null,
  })

  return { status: 'succeeded', signalId, barOpenTime }
}
