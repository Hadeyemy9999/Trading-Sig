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
  timeframe: '1h'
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
  instrument: string
  timeframe: '1h'
  minBars: number
  evaluate(bars: Bar[]): StrategyCandidate | null
}

export type Signal = StrategyCandidate & {
  id: string
  seq: number
  createdAt: Date
}
