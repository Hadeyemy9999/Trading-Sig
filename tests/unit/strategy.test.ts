import { describe, expect, it } from 'vitest'
import {
  barsFromRows,
  flatBars,
  flatRows,
  minuteBarsFromRows,
} from './fixtures/bars'
import { donchianChannel, emaOnClose, wilderAtr } from '@/features/signals/indicators'
import { ACTIVE_STRATEGY, getStrategy } from '@/features/signals/registry'
import {
  createDonchianEmaBreakoutStrategy,
  XAUUSD_DONCHIAN_V1,
  XAUUSD_DONCHIAN_V1_CONFIG,
} from '@/features/signals/strategies/donchian-ema-breakout'
import { createEmaCrossStrategy } from '@/features/signals/strategies/ema-cross'

const flatMinuteRows = flatRows(50)

describe('ACTIVE_STRATEGY (EMA 15 × EMA 50, 1M)', () => {
  it('is the binary-option crossover strategy on a basket of at least 10 pairs', () => {
    expect(ACTIVE_STRATEGY.version).toBe('binary-1m-ema15-ema50-cross-v1')
    expect(ACTIVE_STRATEGY.timeframe).toBe('1m')
    expect(ACTIVE_STRATEGY.minBars).toBe(51)
    expect(ACTIVE_STRATEGY.durationMinutes).toBe(15)
    expect(ACTIVE_STRATEGY.entryWindowMinutes).toBe(5)
    expect(ACTIVE_STRATEGY.instruments.length).toBeGreaterThanOrEqual(10)
    for (const pair of ['EUR/USD', 'GBP/USD', 'USD/JPY', 'XAU/USD', 'BTC/USD']) {
      expect(ACTIVE_STRATEGY.instruments).toContain(pair)
    }
  })

  it('returns a BUY on a fresh EMA 15 cross above EMA 50', () => {
    const bars = minuteBarsFromRows([...flatMinuteRows, { high: '111', low: '99', close: '110' }])
    expect(ACTIVE_STRATEGY.evaluate(bars, 'EUR/USD')).toMatchObject({
      instrument: 'EUR/USD',
      timeframe: '1m',
      strategyVersion: ACTIVE_STRATEGY.version,
      barOpenTime: new Date('2026-12-29T14:00:00Z'),
      direction: 'long',
      entryPrice: '110',
      stopPrice: '110',
      targetPrice: '110',
      atr: '0',
    })
  })

  it('returns a SELL on a fresh EMA 15 cross below EMA 50', () => {
    const bars = minuteBarsFromRows([...flatMinuteRows, { high: '101', low: '89', close: '90' }])
    expect(ACTIVE_STRATEGY.evaluate(bars, 'GBP/USD')).toMatchObject({
      instrument: 'GBP/USD',
      direction: 'short',
      entryPrice: '90',
    })
  })

  it('does not repeat the signal while the EMAs stay crossed', () => {
    const bars = minuteBarsFromRows([
      ...flatMinuteRows,
      { high: '111', low: '99', close: '110' },
      { high: '106', low: '104', close: '105' },
    ])
    expect(ACTIVE_STRATEGY.evaluate(bars, 'EUR/USD')).toBeNull()
  })

  it('does not fire when the EMAs stay equal or when fewer than 51 bars exist', () => {
    expect(ACTIVE_STRATEGY.evaluate(minuteBarsFromRows(flatMinuteRows), 'EUR/USD')).toBeNull()
    expect(
      ACTIVE_STRATEGY.evaluate(minuteBarsFromRows(flatMinuteRows.slice(0, 49)), 'EUR/USD'),
    ).toBeNull()
  })

  it('defaults to the first monitored pair when no instrument is given', () => {
    const bars = minuteBarsFromRows([...flatMinuteRows, { high: '111', low: '99', close: '110' }])
    expect(ACTIVE_STRATEGY.evaluate(bars)?.instrument).toBe('EUR/USD')
  })
})

describe('strategy module and registry', () => {
  it('registers both versions and resolves them by version', () => {
    expect(ACTIVE_STRATEGY.version).toBe('binary-1m-ema15-ema50-cross-v1')
    expect(getStrategy(ACTIVE_STRATEGY.version)).toBe(ACTIVE_STRATEGY)
    expect(getStrategy(XAUUSD_DONCHIAN_V1.version)).toBe(XAUUSD_DONCHIAN_V1)
    expect(getStrategy('missing-version')).toBeNull()
  })

  it('builds a separately versioned crossover variant from config', () => {
    const variant = createEmaCrossStrategy({
      version: 'test-ema-cross-v2',
      timeframe: '1m',
      fastPeriod: 15,
      slowPeriod: 50,
      durationMinutes: 10,
      entryWindowMinutes: 3,
      instruments: ['EUR/USD'],
    })
    const bars = minuteBarsFromRows([...flatMinuteRows, { high: '111', low: '99', close: '110' }])
    expect(variant.evaluate(bars)).toMatchObject({
      strategyVersion: 'test-ema-cross-v2',
      instrument: 'EUR/USD',
      direction: 'long',
    })
    expect(variant.durationMinutes).toBe(10)
  })

  it('keeps the released Donchian version working for XAU/USD 1-hour bars', () => {
    const bars = barsFromRows([...flatRows(54), { high: '103', low: '100', close: '102' }])
    expect(XAUUSD_DONCHIAN_V1.evaluate(bars)).toEqual({
      instrument: 'XAU/USD',
      timeframe: '1h',
      strategyVersion: XAUUSD_DONCHIAN_V1_CONFIG.version,
      barOpenTime: new Date('2026-12-29T14:00:00Z'),
      direction: 'long',
      entryPrice: '102',
      stopPrice: '98.89286',
      targetPrice: '108.21429',
      atr: '2.07143',
    })

    const variant = createDonchianEmaBreakoutStrategy({
      version: 'test-donchian-v2',
      instrument: 'XAU/USD',
      timeframe: '1h',
      emaPeriod: 50,
      channelPeriod: 19,
      atrPeriod: 14,
      stopAtrMultiple: '1.5',
      rewardRisk: '2',
    })
    expect(variant.evaluate(bars)).toMatchObject({
      strategyVersion: 'test-donchian-v2',
      direction: 'long',
    })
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
