import Decimal from 'decimal.js'
import { MARKET_INSTRUMENT_NAMES } from '@/features/market/instruments'
import { emaOnClose } from '../indicators'
import type { StrategyCandidate, StrategyDefinition } from '../types'

export type EmaCrossConfig = {
  version: string
  timeframe: '1m'
  fastPeriod: number
  slowPeriod: number
  durationMinutes: number
  entryWindowMinutes: number
  instruments?: readonly string[]
}

function round5(value: Decimal): string {
  return value.toDecimalPlaces(5, Decimal.ROUND_HALF_UP).toFixed()
}

function parsePositivePrice(value: string): Decimal | null {
  try {
    const price = new Decimal(value)
    return price.isFinite() && price.gt(0) ? price : null
  } catch {
    return null
  }
}

/**
 * Binary-option crossover strategy.
 * A signal prints only on the fresh closed bar where EMA(fast) crosses EMA(slow).
 * The option runs for `durationMinutes`; no new signal repeats while the EMAs stay crossed.
 */
export function createEmaCrossStrategy(config: EmaCrossConfig): StrategyDefinition {
  const minBars = config.slowPeriod + 1
  const instruments = config.instruments ?? MARKET_INSTRUMENT_NAMES

  return {
    version: config.version,
    label: `EMA ${config.fastPeriod} × EMA ${config.slowPeriod} crossover`,
    timeframe: config.timeframe,
    instruments,
    minBars,
    durationMinutes: config.durationMinutes,
    entryWindowMinutes: config.entryWindowMinutes,
    evaluate(bars, instrument) {
      if (bars.length < minBars) return null

      const current = bars.at(-1)
      if (!current) return null
      const entry = parsePositivePrice(current.close)
      if (!entry) return null

      const fastNow = emaOnClose(bars, config.fastPeriod)
      const slowNow = emaOnClose(bars, config.slowPeriod)
      const previousBars = bars.slice(0, -1)
      const fastPrevious = emaOnClose(previousBars, config.fastPeriod)
      const slowPrevious = emaOnClose(previousBars, config.slowPeriod)
      if (!fastNow || !slowNow || !fastPrevious || !slowPrevious) return null

      let direction: 'long' | 'short' | null = null
      if (fastPrevious.lte(slowPrevious) && fastNow.gt(slowNow)) {
        direction = 'long'
      } else if (fastPrevious.gte(slowPrevious) && fastNow.lt(slowNow)) {
        direction = 'short'
      }
      if (!direction) return null

      const targetInstrument = instrument ?? instruments[0]
      if (!targetInstrument) return null

      const entryPrice = round5(entry)
      const candidate: StrategyCandidate = {
        instrument: targetInstrument,
        timeframe: config.timeframe,
        strategyVersion: config.version,
        barOpenTime: current.openTime,
        direction,
        entryPrice,
        // Legacy columns in the signals table. Binary-option signals use duration, not levels.
        stopPrice: entryPrice,
        targetPrice: entryPrice,
        atr: '0',
      }
      return candidate
    },
  }
}

export const EMA_CROSS_V1_CONFIG: EmaCrossConfig = {
  version: 'binary-1m-ema15-ema50-cross-v1',
  timeframe: '1m',
  fastPeriod: 15,
  slowPeriod: 50,
  durationMinutes: 15,
  entryWindowMinutes: 5,
}

export const EMA_CROSS_V1 = createEmaCrossStrategy(EMA_CROSS_V1_CONFIG)
