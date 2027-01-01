import { timeframeMs, type Timeframe } from '@/features/market/timeframes'
import { getStrategy } from '@/features/signals/registry'
import { formatUtc } from '@/lib/format'

export function formatBarClose(barOpenTime: Date, timeframe: Timeframe = '1m'): string {
  return formatUtc(new Date(barOpenTime.getTime() + timeframeMs(timeframe)), 'datetime')
}

export type SignalStrategyDisplay = {
  label: string
  timeframe: Timeframe
}

/** Reads the strategy text and timeframe from the signal's strategy version. */
export function describeSignalStrategy(
  strategyVersion: string,
  fallbackTimeframe: Timeframe,
): SignalStrategyDisplay {
  const strategy = getStrategy(strategyVersion)
  if (!strategy) {
    return {
      label: strategyVersion || 'Unknown strategy',
      timeframe: fallbackTimeframe,
    }
  }
  return { label: strategy.label, timeframe: strategy.timeframe }
}
