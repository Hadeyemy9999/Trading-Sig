import { describe, expect, it } from 'vitest'
import { flatRows, minuteBarsFromRows } from './fixtures/bars'
import { toChartBars } from '@/features/market/chart-series'
import { describeLiveStrategy } from '@/features/signals/live-strategy'

const lastOpen = new Date('2026-12-29T14:00:00Z').getTime()
const afterClose = lastOpen + 60_000
const flat = flatRows(50)

describe('describeLiveStrategy', () => {
  it('reports warming_up with fewer than 51 closed bars', () => {
    const bars = toChartBars(minuteBarsFromRows(flat))
    const snapshot = describeLiveStrategy(bars, afterClose, 'EUR/USD')

    expect(snapshot.state).toBe('warming_up')
    expect(snapshot.closedBars).toBe(50)
    expect(snapshot.minBars).toBe(51)
    expect(snapshot.candidate).toBeNull()
    expect(snapshot.slowEma).toBeCloseTo(100)
    expect(snapshot.lastClose).toBe(100)
  })

  it('finds a long fresh crossover on the last closed bar and sets both windows', () => {
    const bars = toChartBars(
      minuteBarsFromRows([...flat, { high: '111', low: '99', close: '110' }]),
    )
    const snapshot = describeLiveStrategy(bars, afterClose, 'EUR/USD')

    expect(snapshot.state).toBe('long')
    expect(snapshot.candidate).toMatchObject({
      instrument: 'EUR/USD',
      timeframe: '1m',
      strategyVersion: 'binary-1m-ema15-ema50-cross-v1',
      direction: 'long',
      entryPrice: '110',
    })
    expect(snapshot.lastClose).toBe(110)
    expect(snapshot.fastEma).toBeCloseTo(101.25)
    expect(snapshot.slowEma).toBeCloseTo(100.39216, 3)
    expect(snapshot.entryWindowEndsAt).toBe(afterClose + 5 * 60_000)
    expect(snapshot.tradeEndsAt).toBe(afterClose + 15 * 60_000)
  })

  it('finds a short fresh crossover', () => {
    const bars = toChartBars(
      minuteBarsFromRows([...flat, { high: '101', low: '89', close: '90' }]),
    )
    const snapshot = describeLiveStrategy(bars, afterClose, 'GBP/USD')

    expect(snapshot.state).toBe('short')
    expect(snapshot.candidate).toMatchObject({
      instrument: 'GBP/USD',
      direction: 'short',
      entryPrice: '90',
    })
  })

  it('ignores the still-forming bar until it closes', () => {
    const bars = toChartBars(
      minuteBarsFromRows([...flat, { high: '111', low: '99', close: '110' }]),
    )
    const snapshot = describeLiveStrategy(bars, lastOpen + 30_000, 'EUR/USD')

    expect(snapshot.state).toBe('warming_up')
    expect(snapshot.candidate).toBeNull()
    expect(snapshot.closedBars).toBe(50)
  })
})
