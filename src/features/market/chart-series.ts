import type { Bar } from '@/features/signals/types'

export const CHART_BAR_MS = 3_600_000

export type ChartBar = {
  openTime: number
  open: number
  high: number
  low: number
  close: number
}

export type ChannelPoint = {
  upper: number
  lower: number
}

function validPeriod(period: number): boolean {
  return Number.isInteger(period) && period > 0
}

export function toChartBars(bars: Bar[]): ChartBar[] {
  return bars.map((bar) => ({
    openTime: bar.openTime.getTime(),
    open: Number(bar.open),
    high: Number(bar.high),
    low: Number(bar.low),
    close: Number(bar.close),
  }))
}

export function toStrategyBars(bars: ChartBar[]): Bar[] {
  return bars.map((bar) => ({
    openTime: new Date(bar.openTime),
    open: String(bar.open),
    high: String(bar.high),
    low: String(bar.low),
    close: String(bar.close),
  }))
}

/** EMA seeded with the simple average of the first `period` closes, like `emaOnClose`. */
export function emaSeries(bars: ChartBar[], period: number): (number | null)[] {
  const out: (number | null)[] = bars.map(() => null)
  if (!validPeriod(period) || bars.length < period) return out

  let sum = 0
  for (let index = 0; index < period; index += 1) sum += bars[index]?.close ?? 0
  let ema = sum / period
  out[period - 1] = ema

  const multiplier = 2 / (period + 1)
  for (let index = period; index < bars.length; index += 1) {
    const close = bars[index]?.close
    if (close === undefined) break
    ema = (close - ema) * multiplier + ema
    out[index] = ema
  }
  return out
}

/** Channel of the `period` bars before the bar at each index, shifted back by `shift` bars. */
export function donchianSeries(
  bars: ChartBar[],
  period: number,
  shift = 1,
): (ChannelPoint | null)[] {
  const out: (ChannelPoint | null)[] = bars.map(() => null)
  if (!validPeriod(period) || !Number.isInteger(shift) || shift < 1) return out

  for (let index = period + shift - 1; index < bars.length; index += 1) {
    const end = index - shift + 1
    const start = end - period
    let upper = -Infinity
    let lower = Infinity
    for (let cursor = start; cursor < end; cursor += 1) {
      const bar = bars[cursor]
      if (!bar) continue
      if (bar.high > upper) upper = bar.high
      if (bar.low < lower) lower = bar.low
    }
    out[index] = { upper, lower }
  }
  return out
}

/** Wilder ATR series, matching `wilderAtr` at the last index. */
export function atrSeries(bars: ChartBar[], period: number): (number | null)[] {
  const out: (number | null)[] = bars.map(() => null)
  if (!validPeriod(period) || bars.length < period) return out

  const ranges: number[] = []
  for (let index = 0; index < bars.length; index += 1) {
    const bar = bars[index]
    if (!bar) return out
    if (index === 0) {
      ranges.push(bar.high - bar.low)
      continue
    }
    const previousClose = bars[index - 1]?.close ?? bar.close
    ranges.push(
      Math.max(
        bar.high - bar.low,
        Math.abs(bar.high - previousClose),
        Math.abs(bar.low - previousClose),
      ),
    )
  }

  let sum = 0
  for (let index = 0; index < period; index += 1) sum += ranges[index] ?? 0
  let atr = sum / period
  out[period - 1] = atr

  for (let index = period; index < bars.length; index += 1) {
    atr = (atr * (period - 1) + (ranges[index] ?? 0)) / period
    out[index] = atr
  }
  return out
}
