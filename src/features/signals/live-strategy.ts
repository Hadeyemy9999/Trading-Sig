import { ACTIVE_STRATEGY, ACTIVE_STRATEGY_CONFIG } from '@/features/signals/registry'
import type { StrategyCandidate } from '@/features/signals/types'
import { timeframeMs } from '@/features/market/timeframes'
import { emaSeries, toStrategyBars, type ChartBar } from '@/features/market/chart-series'

export type LiveStrategyState = 'warming_up' | 'no_setup' | 'long' | 'short'

export type LiveStrategySnapshot = {
  state: LiveStrategyState
  closedBars: number
  minBars: number
  lastClose: number | null
  fastEma: number | null
  slowEma: number | null
  candidate: StrategyCandidate | null
  entryWindowEndsAt: number | null
  tradeEndsAt: number | null
}

/** Evaluates the active strategy on the closed bars of one instrument from live chart data. */
export function describeLiveStrategy(
  bars: ChartBar[],
  nowMs: number,
  instrument: string,
): LiveStrategySnapshot {
  const config = ACTIVE_STRATEGY_CONFIG
  const barMs = timeframeMs(ACTIVE_STRATEGY.timeframe)
  const closed = bars.filter((bar) => bar.openTime + barMs <= nowMs)
  const last = closed.at(-1) ?? null

  const base = {
    closedBars: closed.length,
    minBars: ACTIVE_STRATEGY.minBars,
    lastClose: last?.close ?? null,
    fastEma: emaSeries(closed, config.fastPeriod).at(-1) ?? null,
    slowEma: emaSeries(closed, config.slowPeriod).at(-1) ?? null,
    candidate: null as StrategyCandidate | null,
    entryWindowEndsAt: null as number | null,
    tradeEndsAt: null as number | null,
  }

  if (closed.length < ACTIVE_STRATEGY.minBars) {
    return { ...base, state: 'warming_up' }
  }

  const candidate = ACTIVE_STRATEGY.evaluate(toStrategyBars(closed), instrument)
  if (!candidate) return { ...base, state: 'no_setup' }

  const barClose = candidate.barOpenTime.getTime() + barMs
  return {
    ...base,
    state: candidate.direction,
    candidate,
    entryWindowEndsAt: barClose + (config.entryWindowMinutes ?? 0) * 60_000,
    tradeEndsAt: barClose + (config.durationMinutes ?? 0) * 60_000,
  }
}
