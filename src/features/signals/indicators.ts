import Decimal from 'decimal.js'
import type { Bar } from './types'

function validPeriod(period: number): boolean {
  return Number.isInteger(period) && period > 0
}

function parsePositivePrice(value: string): Decimal | null {
  try {
    const price = new Decimal(value)
    return price.isFinite() && price.gt(0) ? price : null
  } catch {
    return null
  }
}

export function emaOnClose(bars: Bar[], period: number): Decimal | null {
  if (!validPeriod(period) || bars.length < period) return null

  const closes: Decimal[] = []
  for (const bar of bars) {
    const close = parsePositivePrice(bar.close)
    if (!close) return null
    closes.push(close)
  }

  let ema = closes
    .slice(0, period)
    .reduce((sum, close) => sum.plus(close), new Decimal(0))
    .div(period)
  const multiplier = new Decimal(2).div(period + 1)

  for (let index = period; index < closes.length; index += 1) {
    const close = closes[index]
    if (!close) return null
    ema = close.minus(ema).times(multiplier).plus(ema)
  }

  return ema
}

export function donchianChannel(
  bars: Bar[],
  period: number,
  fromEnd: number,
): { upper: Decimal; lower: Decimal } | null {
  if (!validPeriod(period) || !Number.isInteger(fromEnd) || fromEnd < 1) return null

  const end = bars.length - fromEnd
  const start = end - period
  if (start < 0) return null

  let upper: Decimal | null = null
  let lower: Decimal | null = null

  for (let index = start; index < end; index += 1) {
    const bar = bars[index]
    if (!bar) return null
    const high = parsePositivePrice(bar.high)
    const low = parsePositivePrice(bar.low)
    if (!high || !low || high.lt(low)) return null
    upper = upper === null || high.gt(upper) ? high : upper
    lower = lower === null || low.lt(lower) ? low : lower
  }

  if (!upper || !lower) return null
  return { upper, lower }
}

function trueRanges(bars: Bar[]): Decimal[] | null {
  const ranges: Decimal[] = []

  for (let index = 0; index < bars.length; index += 1) {
    const bar = bars[index]
    if (!bar) return null
    const high = parsePositivePrice(bar.high)
    const low = parsePositivePrice(bar.low)
    if (!high || !low || high.lt(low)) return null

    if (index === 0) {
      ranges.push(high.minus(low))
      continue
    }

    const previous = bars[index - 1]
    if (!previous) return null
    const previousClose = parsePositivePrice(previous.close)
    if (!previousClose) return null
    ranges.push(
      Decimal.max(
        high.minus(low),
        high.minus(previousClose).abs(),
        low.minus(previousClose).abs(),
      ),
    )
  }

  return ranges
}

export function wilderAtr(bars: Bar[], period: number): Decimal | null {
  if (!validPeriod(period) || bars.length < period + 1) return null

  const ranges = trueRanges(bars)
  if (!ranges) return null

  let atr = ranges
    .slice(0, period)
    .reduce((sum, range) => sum.plus(range), new Decimal(0))
    .div(period)

  for (let index = period; index < ranges.length; index += 1) {
    const range = ranges[index]
    if (!range) return null
    atr = atr.times(period - 1).plus(range).div(period)
  }

  return atr
}
