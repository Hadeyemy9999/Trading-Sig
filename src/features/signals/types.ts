import type { Timeframe } from '@/features/market/timeframes'

export type Bar = {
  openTime: Date
  open: string
  high: string
  low: string
  close: string
}

export type SignalDirection = 'long' | 'short'

export type StrategyCandidate = {
  instrument: string
  timeframe: Timeframe
  strategyVersion: string
  barOpenTime: Date
  direction: SignalDirection
  entryPrice: string
  stopPrice: string
  targetPrice: string
  atr: string
}

export type StrategyDefinition = {
  version: string
  label: string
  timeframe: Timeframe
  instruments: readonly string[]
  minBars: number
  durationMinutes?: number
  entryWindowMinutes?: number
  evaluate(bars: Bar[], instrument?: string): StrategyCandidate | null
}

export type Signal = StrategyCandidate & {
  id: string
  seq: number
  createdAt: Date
}
