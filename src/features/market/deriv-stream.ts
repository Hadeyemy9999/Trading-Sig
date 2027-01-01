import { z } from 'zod'
import { derivSymbolFor } from './instruments'
import { derivGranularity, type ChartTimeframe } from './timeframes'
import type { ChartBar } from './chart-series'

export type { ChartBar } from './chart-series'

export const DERIV_STREAM_URL = 'wss://api.derivws.com/trading/v1/options/ws/public'
export const DEFAULT_STREAM_COUNT = 180
export const DEFAULT_MAX_BARS = 240

export type DerivStreamEvent =
  | { type: 'candles'; bars: ChartBar[] }
  | { type: 'update'; bar: ChartBar }
  | { type: 'error'; code: string | null }
  | { type: 'ignored' }

const candleSchema = z.object({
  epoch: z.coerce.number().int().positive(),
  open: z.coerce.number().positive(),
  high: z.coerce.number().positive(),
  low: z.coerce.number().positive(),
  close: z.coerce.number().positive(),
})

const ohlcSchema = z.object({
  open_time: z.coerce.number().int().positive().optional(),
  epoch: z.coerce.number().int().positive().optional(),
  open: z.coerce.number().positive(),
  high: z.coerce.number().positive(),
  low: z.coerce.number().positive(),
  close: z.coerce.number().positive(),
})

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function candleStreamRequest(
  instrument: string,
  timeframe: ChartTimeframe = '1m',
  count = DEFAULT_STREAM_COUNT,
): string | null {
  const symbol = derivSymbolFor(instrument)
  if (!symbol) return null
  return JSON.stringify({
    ticks_history: symbol,
    adjust_start_time: 1,
    count,
    end: 'latest',
    granularity: derivGranularity(timeframe),
    style: 'candles',
    subscribe: 1,
  })
}

export function parseDerivStreamMessage(raw: string): DerivStreamEvent {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { type: 'ignored' }
  }
  if (!isRecord(parsed)) return { type: 'ignored' }
  if (parsed.error) {
    const error = isRecord(parsed.error) ? parsed.error : null
    return { type: 'error', code: typeof error?.code === 'string' ? error.code : null }
  }

  if (parsed.msg_type === 'candles' && Array.isArray(parsed.candles)) {
    const byEpoch = new Map<number, ChartBar>()
    for (const value of parsed.candles) {
      const candle = candleSchema.safeParse(value)
      if (!candle.success) return { type: 'ignored' }
      byEpoch.set(candle.data.epoch, {
        openTime: candle.data.epoch * 1000,
        open: candle.data.open,
        high: candle.data.high,
        low: candle.data.low,
        close: candle.data.close,
      })
    }
    const bars = [...byEpoch.values()].sort((left, right) => left.openTime - right.openTime)
    return { type: 'candles', bars }
  }

  if (parsed.msg_type === 'ohlc' && isRecord(parsed.ohlc)) {
    const ohlc = ohlcSchema.safeParse(parsed.ohlc)
    if (!ohlc.success) return { type: 'ignored' }
    const epoch = ohlc.data.open_time ?? ohlc.data.epoch
    if (epoch === undefined) return { type: 'ignored' }
    return {
      type: 'update',
      bar: {
        openTime: epoch * 1000,
        open: ohlc.data.open,
        high: ohlc.data.high,
        low: ohlc.data.low,
        close: ohlc.data.close,
      },
    }
  }

  return { type: 'ignored' }
}

export function mergeChartBar(
  bars: ChartBar[],
  bar: ChartBar,
  maxBars = DEFAULT_MAX_BARS,
): ChartBar[] {
  const last = bars.at(-1)
  if (!last || bar.openTime > last.openTime) {
    return [...bars, bar].slice(-maxBars)
  }
  if (bar.openTime === last.openTime) {
    return [...bars.slice(0, -1), bar]
  }
  const index = bars.findIndex((item) => item.openTime === bar.openTime)
  if (index === -1) return bars
  const next = bars.slice()
  next[index] = bar
  return next
}

export function mergeChartBars(
  bars: ChartBar[],
  incoming: ChartBar[],
  maxBars = DEFAULT_MAX_BARS,
): ChartBar[] {
  let next = bars
  for (const bar of incoming) next = mergeChartBar(next, bar, maxBars)
  return next
}
