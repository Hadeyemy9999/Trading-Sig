import type { Bar } from '@/features/signals/types'
import type { Timeframe } from './timeframes'

export type { Timeframe } from './timeframes'

export type MarketDataErrorCode = 'provider' | 'invalid' | 'network'

export class MarketDataError extends Error {
  readonly code: MarketDataErrorCode

  constructor(code: MarketDataErrorCode, message: string) {
    super(message)
    this.name = 'MarketDataError'
    this.code = code
  }
}

export type MarketDataProvider = {
  name: string
  fetchClosedBars(instrument: string, timeframe: Timeframe, now: Date): Promise<Bar[]>
}
