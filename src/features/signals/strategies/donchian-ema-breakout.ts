import Decimal from 'decimal.js'
import { donchianChannel, emaOnClose, wilderAtr } from '../indicators'
import type { StrategyCandidate, StrategyDefinition } from '../types'

export type DonchianEmaBreakoutConfig = {
  version: string
  instrument: string
  timeframe: '1h'
  emaPeriod: number
  channelPeriod: number
  atrPeriod: number
  stopAtrMultiple: string
  rewardRisk: string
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

export function createDonchianEmaBreakoutStrategy(config: DonchianEmaBreakoutConfig): StrategyDefinition {
  const minBars = Math.max(config.emaPeriod + 1, config.channelPeriod + 2, config.atrPeriod + 1)

  return {
    version: config.version,
    label: `Donchian ${config.channelPeriod} breakout × EMA ${config.emaPeriod}`,
    timeframe: config.timeframe,
    instruments: [config.instrument],
    minBars,
    evaluate(bars, instrument) {
      if (bars.length < minBars) return null

      const current = bars.at(-1)
      const previous = bars.at(-2)
      if (!current || !previous) return null

      const entry = parsePositivePrice(current.close)
      const previousClose = parsePositivePrice(previous.close)
      if (!entry || !previousClose) return null

      const ema = emaOnClose(bars, config.emaPeriod)
      const channel = donchianChannel(bars, config.channelPeriod, 1)
      const previousChannel = donchianChannel(bars, config.channelPeriod, 2)
      const atr = wilderAtr(bars, config.atrPeriod)
      if (!ema || !channel || !previousChannel || !atr || atr.lte(0)) return null

      let direction: 'long' | 'short' | null = null
      if (
        previousClose.lte(previousChannel.upper) &&
        entry.gt(channel.upper) &&
        entry.gt(ema)
      ) {
        direction = 'long'
      } else if (
        previousClose.gte(previousChannel.lower) &&
        entry.lt(channel.lower) &&
        entry.lt(ema)
      ) {
        direction = 'short'
      }

      if (!direction) return null

      const stopMultiple = new Decimal(config.stopAtrMultiple)
      const rewardRisk = new Decimal(config.rewardRisk)
      if (!stopMultiple.isFinite() || stopMultiple.lte(0) || !rewardRisk.isFinite() || rewardRisk.lte(0)) {
        return null
      }

      const stopDistance = stopMultiple.times(atr)
      const stop = direction === 'long' ? entry.minus(stopDistance) : entry.plus(stopDistance)
      const target =
        direction === 'long'
          ? entry.plus(stopDistance.times(rewardRisk))
          : entry.minus(stopDistance.times(rewardRisk))

      if (direction === 'long' && !(stop.lt(entry) && target.gt(entry))) return null
      if (direction === 'short' && !(stop.gt(entry) && target.lt(entry))) return null

      const candidate: StrategyCandidate = {
        instrument: instrument ?? config.instrument,
        timeframe: config.timeframe,
        strategyVersion: config.version,
        barOpenTime: current.openTime,
        direction,
        entryPrice: round5(entry),
        stopPrice: round5(stop),
        targetPrice: round5(target),
        atr: round5(atr),
      }

      return candidate
    },
  }
}

export const XAUUSD_DONCHIAN_V1_CONFIG: DonchianEmaBreakoutConfig = {
  version: 'xauusd-1h-donchian-20-ema50-atr14-v1',
  instrument: 'XAU/USD',
  timeframe: '1h',
  emaPeriod: 50,
  channelPeriod: 20,
  atrPeriod: 14,
  stopAtrMultiple: '1.5',
  rewardRisk: '2',
}

export const XAUUSD_DONCHIAN_V1 = createDonchianEmaBreakoutStrategy(XAUUSD_DONCHIAN_V1_CONFIG)
