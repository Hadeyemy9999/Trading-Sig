import { describe, expect, it } from 'vitest'
import { barsFromRows, flatBars, flatRows } from './fixtures/bars'
import { donchianChannel, emaOnClose, wilderAtr } from '@/features/signals/indicators'
import { ACTIVE_STRATEGY, getStrategy } from '@/features/signals/registry'
import { createDonchianEmaBreakoutStrategy } from '@/features/signals/strategies/donchian-ema-breakout'

describe('ACTIVE_STRATEGY', () => {
  it('returns a long fresh breakout with ATR stop and 2R target', () => {
    const bars = barsFromRows([...flatRows(54), { high: '103', low: '100', close: '102' }])
    expect(ACTIVE_STRATEGY.evaluate(bars)).toEqual({
      instrument: 'XAU/USD',
      timeframe: '1h',
      strategyVersion: ACTIVE_STRATEGY.version,
      barOpenTime: new Date('2026-12-29T14:00:00Z'),
      direction: 'long',
      entryPrice: '102',
      stopPrice: '98.89286',
      targetPrice: '108.21429',
      atr: '2.07143',
    })
  })

  it('returns a short fresh breakout', () => {
    const bars = barsFromRows([...flatRows(54), { high: '100', low: '98', close: '98' }])
    expect(ACTIVE_STRATEGY.evaluate(bars)).toMatchObject({
      direction: 'short',
      entryPrice: '98',
      stopPrice: '101',
      targetPrice: '92',
      atr: '2',
    })
  })

  it('does not fire when the close only touches the channel', () => {
    const bars = barsFromRows([...flatRows(54), { high: '101', low: '99', close: '101' }])
    expect(ACTIVE_STRATEGY.evaluate(bars)).toBeNull()
  })

  it('does not fire when the previous close was already above the previous channel', () => {
    const bars = barsFromRows([
      ...flatRows(53),
      { high: '103', low: '100', close: '102' },
      { high: '105', low: '102', close: '104' },
    ])
    expect(ACTIVE_STRATEGY.evaluate(bars)).toBeNull()
  })

  it('does not fire when the trend filter disagrees', () => {
    const highTrend = Array.from({ length: 30 }, () => ({ high: '111', low: '109', close: '110' }))
    const lowTrend = Array.from({ length: 20 }, () => ({ high: '93', low: '89', close: '90' }))
    const bars = barsFromRows([...highTrend, ...lowTrend, { high: '95', low: '92', close: '94' }])
    expect(ACTIVE_STRATEGY.evaluate(bars)).toBeNull()
  })

  it('returns null with fewer than 51 bars', () => {
    expect(ACTIVE_STRATEGY.evaluate(flatBars(50))).toBeNull()
  })
})

describe('indicators', () => {
  it('uses Wilder smoothing and returns null before enough bars exist', () => {
    expect(wilderAtr(flatBars(14), 14)).toBeNull()
    expect(wilderAtr(flatBars(15), 14)?.toFixed(5)).toBe('2.00000')
  })

  it('excludes bars before each channel endpoint', () => {
    const bars = barsFromRows([
      ...flatRows(22),
      { high: '110', low: '90', close: '100' },
      { high: '101', low: '99', close: '100' },
    ])
    const current = donchianChannel(bars, 20, 1)
    const previous = donchianChannel(bars, 20, 2)
    expect(current?.upper.toString()).toBe('110')
    expect(current?.lower.toString()).toBe('90')
    expect(previous?.upper.toString()).toBe('101')
    expect(previous?.lower.toString()).toBe('99')
  })

  it('seeds EMA with a simple average', () => {
    const bars = barsFromRows([...flatRows(49), { high: '111', low: '109', close: '110' }])
    expect(emaOnClose(bars, 50)?.toFixed(1)).toBe('100.2')
  })
})

describe('strategy module and registry', () => {
  it('registers the current version as active and resolves it by version', () => {
    expect(ACTIVE_STRATEGY.version).toBe('xauusd-1h-donchian-20-ema50-atr14-v1')
    expect(ACTIVE_STRATEGY.minBars).toBe(51)
    expect(getStrategy(ACTIVE_STRATEGY.version)).toBe(ACTIVE_STRATEGY)
    expect(getStrategy('missing-version')).toBeNull()
  })

  it('builds a separately versioned variant from config without editing rule code', () => {
    const variant = createDonchianEmaBreakoutStrategy({
      version: 'test-v2',
      instrument: 'XAU/USD',
      timeframe: '1h',
      emaPeriod: 50,
      channelPeriod: 19,
      atrPeriod: 14,
      stopAtrMultiple: '1.5',
      rewardRisk: '2',
    })
    const bars = barsFromRows([...flatRows(54), { high: '103', low: '100', close: '102' }])
    expect(variant.evaluate(bars)).toMatchObject({ strategyVersion: 'test-v2', direction: 'long' })
  })
})
