import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CandlestickChart } from '@/components/candlestick-chart'
import { toChartBars } from '@/features/market/chart-series'
import { barsFromRows, flatRows } from './fixtures/bars'

describe('CandlestickChart', () => {
  it('draws candles, the fast yellow EMA, the slow blue EMA, and the last price', () => {
    const bars = toChartBars(
      barsFromRows([...flatRows(54), { high: '103', low: '100', close: '102' }]),
    )
    const { container } = render(
      <CandlestickChart
        instrument="EUR/USD"
        timeframe="1m"
        bars={bars}
        fastPeriod={15}
        slowPeriod={50}
      />,
    )

    const svg = screen.getByRole('img')
    expect(svg.getAttribute('aria-label')).toMatch(
      /EUR\/USD 1-minute candlestick chart with EMA 15 \(yellow\) and EMA 50 \(blue\)/,
    )
    expect(screen.getAllByText('102.000').length).toBeGreaterThan(0)

    const paths = [...container.querySelectorAll('path')]
    expect(paths).toHaveLength(2)
    expect(paths.every((path) => (path.getAttribute('d') ?? '').length > 0)).toBe(true)
    expect(paths[0]?.getAttribute('stroke')).toBe('#1f4fd8')
    expect(paths[1]?.getAttribute('stroke')).toBe('#d99a00')

    expect(container.querySelectorAll('rect').length).toBeGreaterThan(1)
  })

  it('renders nothing before the first candle arrives', () => {
    const { container } = render(
      <CandlestickChart
        instrument="EUR/USD"
        timeframe="1m"
        bars={[]}
        fastPeriod={15}
        slowPeriod={50}
      />,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
