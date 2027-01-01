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
  signals: number
  signalIds: string[]
  failures: number
}

type InstrumentOutcome =
  | { ok: true; signal: Signal | null }
  | { ok: false; code: string }

async function scanInstrument(
  deps: ScanDeps,
  instrument: string,
  now: Date,
): Promise<InstrumentOutcome> {
  let bars
  try {
    bars = await deps.market.fetchClosedBars(instrument, deps.strategy.timeframe, now)
  } catch {
    return { ok: false, code: 'market_data_unavailable' }
  }

  let candidate: StrategyCandidate | null
  try {
    candidate = deps.strategy.evaluate(bars, instrument)
  } catch {
    return { ok: false, code: 'scan_failed' }
  }

  if (!candidate) return { ok: true, signal: null }

  let signal: Signal
  try {
    signal = await deps.store.saveSignal(candidate)
  } catch {
    return { ok: false, code: 'scan_failed' }
  }

  try {
    await deps.store.enqueueDeliveries(signal.id)
  } catch {
    return { ok: false, code: 'enqueue_failed' }
  }

  return { ok: true, signal }
}

export async function runScan(deps: ScanDeps, now: Date): Promise<ScanResult> {
  const startedAt = new Date(now.getTime())
  const instruments = deps.strategy.instruments

  const outcomes = await Promise.all(
    instruments.map((instrument) => scanInstrument(deps, instrument, now)),
  )

  const signals = outcomes.flatMap((outcome) => (outcome.ok && outcome.signal ? [outcome.signal] : []))
  const failures = outcomes.filter((outcome) => !outcome.ok)
  const failedAll = failures.length === instruments.length
  const firstFailure = failures[0]
  const failureCode = firstFailure && !firstFailure.ok ? firstFailure.code : 'scan_failed'
  const status = failedAll ? 'failed' : 'succeeded'
  const message =
    failures.length === 0 ? null : failedAll ? failureCode : 'partial_failure'
  const firstSignal = signals[0] ?? null

  await deps.store.recordScanRun({
    startedAt,
    finishedAt: new Date(),
    status,
    barOpenTime: firstSignal?.barOpenTime ?? null,
    signalId: firstSignal?.id ?? null,
    message,
  })

  return {
    status,
    signals: signals.length,
    signalIds: signals.map((signal) => signal.id),
    failures: failures.length,
  }
}
