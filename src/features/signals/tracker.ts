import { timeframeMs, type Timeframe } from '@/features/market/timeframes'
import { describeSignalStrategy } from '@/features/signals/format'
import { getStrategy } from '@/features/signals/registry'
import type { Signal } from '@/features/signals/types'

export type TrackerSignal = {
  id: string
  instrument: string
  direction: 'long' | 'short'
  entryPrice: string
  strategyLabel: string
  timeframe: Timeframe
  barOpenTime: number
  durationMinutes: number | null
  entryWindowMinutes: number | null
}

export function toTrackerSignal(signal: Signal): TrackerSignal {
  const strategy = getStrategy(signal.strategyVersion)
  const display = describeSignalStrategy(signal.strategyVersion, signal.timeframe)
  return {
    id: signal.id,
    instrument: signal.instrument,
    direction: signal.direction,
    entryPrice: signal.entryPrice,
    strategyLabel: display.label,
    timeframe: display.timeframe,
    barOpenTime: signal.barOpenTime.getTime(),
    durationMinutes: strategy?.durationMinutes ?? null,
    entryWindowMinutes: strategy?.entryWindowMinutes ?? null,
  }
}

export type SignalLifecycle = 'upcoming' | 'active' | 'running' | 'finished'

export type SignalStatus = {
  state: SignalLifecycle
  label: string
  detail: string
  minutesLeft: number | null
}

export function describeSignalLifecycle(signal: TrackerSignal, nowMs: number): SignalStatus {
  const barClose = signal.barOpenTime + timeframeMs(signal.timeframe)
  const entryWindow = (signal.entryWindowMinutes ?? 0) * 60_000
  const duration = (signal.durationMinutes ?? 0) * 60_000

  if (nowMs < barClose) {
    return { state: 'upcoming', label: 'Printing', detail: 'Bar is still open', minutesLeft: null }
  }

  if (entryWindow > 0 && nowMs < barClose + entryWindow) {
    const left = Math.max(1, Math.ceil((barClose + entryWindow - nowMs) / 60_000))
    return {
      state: 'active',
      label: 'Current active',
      detail: `${left}m entry window left`,
      minutesLeft: left,
    }
  }

  if (duration > 0 && nowMs < barClose + duration) {
    const left = Math.max(1, Math.ceil((barClose + duration - nowMs) / 60_000))
    return {
      state: 'running',
      label: 'Running',
      detail: `Entry closed · ${left}m left`,
      minutesLeft: left,
    }
  }

  return {
    state: 'finished',
    label: 'Finished',
    detail:
      signal.durationMinutes !== null
        ? `Finished ${signal.durationMinutes}m trade`
        : 'Entry window closed',
    minutesLeft: null,
  }
}
