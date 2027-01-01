import { describe, expect, it } from 'vitest'
import {
  describeSignalLifecycle,
  toTrackerSignal,
  type TrackerSignal,
} from '@/features/signals/tracker'
import type { Signal } from '@/features/signals/types'

const barOpenTime = Date.parse('2026-12-29T13:59:00Z')
const barClose = barOpenTime + 60_000

const base: TrackerSignal = {
  id: 's1',
  instrument: 'EUR/USD',
  direction: 'long',
  entryPrice: '1.08542',
  strategyLabel: 'EMA 15 × EMA 50 crossover',
  timeframe: '1m',
  barOpenTime,
  durationMinutes: 15,
  entryWindowMinutes: 5,
}

describe('describeSignalLifecycle', () => {
  it('marks a signal as printing before its bar closes', () => {
    expect(describeSignalLifecycle(base, barClose - 1)).toMatchObject({
      state: 'upcoming',
      label: 'Printing',
    })
  })

  it('marks the entry window as active and counts down minutes left', () => {
    expect(describeSignalLifecycle(base, barClose)).toMatchObject({
      state: 'active',
      label: 'Current active',
      detail: '5m entry window left',
      minutesLeft: 5,
    })
    expect(describeSignalLifecycle(base, barClose + 4 * 60_000 + 1)).toMatchObject({
      state: 'active',
      minutesLeft: 1,
    })
  })

  it('moves to running after the entry window and finishes after the trade duration', () => {
    expect(describeSignalLifecycle(base, barClose + 5 * 60_000)).toMatchObject({
      state: 'running',
      label: 'Running',
      detail: 'Entry closed · 10m left',
      minutesLeft: 10,
    })
    expect(describeSignalLifecycle(base, barClose + 15 * 60_000)).toMatchObject({
      state: 'finished',
      label: 'Finished',
      detail: 'Finished 15m trade',
    })
  })
})

describe('toTrackerSignal', () => {
  const signal: Signal = {
    id: 's1',
    seq: 1,
    instrument: 'EUR/USD',
    timeframe: '1m',
    strategyVersion: 'binary-1m-ema15-ema50-cross-v1',
    barOpenTime: new Date(barOpenTime),
    direction: 'long',
    entryPrice: '1.08542',
    stopPrice: '1.08542',
    targetPrice: '1.08542',
    atr: '0',
    createdAt: new Date(barClose),
  }

  it('adds duration and entry window values from the strategy version', () => {
    expect(toTrackerSignal(signal)).toMatchObject({
      durationMinutes: 15,
      entryWindowMinutes: 5,
      barOpenTime,
    })
  })

  it('leaves the windows empty for a strategy without a trade duration', () => {
    const old: Signal = {
      ...signal,
      strategyVersion: 'xauusd-1h-donchian-20-ema50-atr14-v1',
      timeframe: '1h',
    }
    expect(toTrackerSignal(old)).toMatchObject({
      durationMinutes: null,
      entryWindowMinutes: null,
      timeframe: '1h',
      strategyLabel: 'Donchian 20 breakout × EMA 50',
    })
  })
})
