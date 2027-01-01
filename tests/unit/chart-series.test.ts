import { describe, expect, it } from 'vitest'
import { barsFromRows, flatRows } from './fixtures/bars'
import { atrSeries, donchianSeries, emaSeries, toChartBars } from '@/features/market/chart-series'
import { donchianChannel, emaOnClose, wilderAtr } from '@/features/signals/indicators'

describe('chart series', () => {
  it('matches emaOnClose at the last bar and stays null while warming up', () => {
    const bars = barsFromRows([...flatRows(49), { high: '111', low: '109', close: '110' }])
    const chartBars = toChartBars(bars)
    const series = emaSeries(chartBars, 50)

    expect(series.slice(0, 49).every((value) => value === null)).toBe(true)
    expect(series[49]?.toFixed(1)).toBe(emaOnClose(bars, 50)?.toFixed(1))
    expect(series[49]?.toFixed(1)).toBe('100.2')
  })

  it('matches donchianChannel at the last bar for the same shift', () => {
    const bars = barsFromRows([
      ...flatRows(22),
      { high: '110', low: '90', close: '100' },
      { high: '101', low: '99', close: '100' },
    ])
    const chartBars = toChartBars(bars)

    const shifted1 = donchianSeries(chartBars, 20, 1).at(-1)
    const channel1 = donchianChannel(bars, 20, 1)
    expect(shifted1?.upper).toBe(channel1?.upper.toNumber())
    expect(shifted1?.lower).toBe(channel1?.lower.toNumber())

    const shifted2 = donchianSeries(chartBars, 20, 2).at(-1)
    const channel2 = donchianChannel(bars, 20, 2)
    expect(shifted2?.upper).toBe(channel2?.upper.toNumber())
    expect(shifted2?.lower).toBe(channel2?.lower.toNumber())
  })

  it('matches wilderAtr at the last bar', () => {
    const bars = barsFromRows([...flatRows(54), { high: '103', low: '100', close: '102' }])
    const series = atrSeries(toChartBars(bars), 14)
    expect(series.at(-1)?.toFixed(5)).toBe(wilderAtr(bars, 14)?.toFixed(5))
    expect(series[12]).toBeNull()
    expect(series[13]).not.toBeNull()
  })

  it('converts bars between chart and strategy shapes', () => {
    const bars = barsFromRows(flatRows(3))
    expect(toChartBars(bars)[0]).toEqual({
      openTime: bars[0]?.openTime.getTime(),
      open: 100,
      high: 101,
      low: 99,
      close: 100,
    })
  })
})
