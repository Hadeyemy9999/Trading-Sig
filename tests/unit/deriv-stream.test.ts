import { describe, expect, it } from 'vitest'
import {
  candleStreamRequest,
  mergeChartBar,
  mergeChartBars,
  parseDerivStreamMessage,
  type ChartBar,
} from '@/features/market/deriv-stream'

function bar(openTime: number, close: number): ChartBar {
  return { openTime, open: close - 1, high: close + 1, low: close - 2, close }
}

describe('candleStreamRequest', () => {
  it('subscribes to 1-minute EUR/USD candles from Deriv by default', () => {
    const request = candleStreamRequest('EUR/USD')
    expect(request).not.toBeNull()
    expect(JSON.parse(request ?? '{}')).toMatchObject({
      ticks_history: 'frxEURUSD',
      granularity: 60,
      style: 'candles',
      subscribe: 1,
      end: 'latest',
    })
  })

  it('supports the 5M, 15M and XAU/USD chart requests', () => {
    expect(JSON.parse(candleStreamRequest('EUR/USD', '5m') ?? '{}')).toMatchObject({
      granularity: 300,
    })
    expect(JSON.parse(candleStreamRequest('XAU/USD', '15m') ?? '{}')).toMatchObject({
      ticks_history: 'frxXAUUSD',
      granularity: 900,
    })
  })

  it('returns null for an unknown instrument', () => {
    expect(candleStreamRequest('NOPE/USD')).toBeNull()
  })
})

describe('parseDerivStreamMessage', () => {
  it('parses a candles message in order', () => {
    const event = parseDerivStreamMessage(
      JSON.stringify({
        msg_type: 'candles',
        candles: [
          { epoch: 1700003600, open: 10, high: 12, low: 9, close: 11 },
          { epoch: 1700000000, open: 8, high: 11, low: 7, close: 10 },
        ],
      }),
    )
    expect(event).toEqual({
      type: 'candles',
      bars: [
        { openTime: 1700000000000, open: 8, high: 11, low: 7, close: 10 },
        { openTime: 1700003600000, open: 10, high: 12, low: 9, close: 11 },
      ],
    })
  })

  it('parses an ohlc update by open_time or epoch, with string or numeric prices', () => {
    expect(
      parseDerivStreamMessage(
        JSON.stringify({
          msg_type: 'ohlc',
          ohlc: { open_time: 1700007200, open: 11, high: 13, low: 10, close: 12 },
        }),
      ),
    ).toEqual({
      type: 'update',
      bar: { openTime: 1700007200000, open: 11, high: 13, low: 10, close: 12 },
    })
    expect(
      parseDerivStreamMessage(
        JSON.stringify({
          msg_type: 'ohlc',
          ohlc: {
            open_time: '1700007200',
            open: '11.500',
            high: '13.250',
            low: '10.000',
            close: '12.750',
          },
        }),
      ),
    ).toEqual({
      type: 'update',
      bar: { openTime: 1700007200000, open: 11.5, high: 13.25, low: 10, close: 12.75 },
    })
    expect(
      parseDerivStreamMessage(
        JSON.stringify({
          msg_type: 'ohlc',
          ohlc: { epoch: 1700007200, open: 11, high: 13, low: 10, close: 12 },
        }),
      ),
    ).toMatchObject({ type: 'update' })
  })

  it('ignores errors, invalid JSON, and unrelated messages', () => {
    expect(parseDerivStreamMessage('{}')).toEqual({ type: 'ignored' })
    expect(parseDerivStreamMessage('not json')).toEqual({ type: 'ignored' })
    expect(
      parseDerivStreamMessage(
        JSON.stringify({ msg_type: 'ticks_history', error: { code: 'MarketIsClosed' } }),
      ),
    ).toEqual({ type: 'error', code: 'MarketIsClosed' })
    expect(parseDerivStreamMessage(JSON.stringify({ error: 'bad' }))).toEqual({
      type: 'error',
      code: null,
    })
    expect(parseDerivStreamMessage(JSON.stringify({ msg_type: 'tick', tick: {} }))).toEqual({
      type: 'ignored',
    })
    expect(
      parseDerivStreamMessage(
        JSON.stringify({
          msg_type: 'ohlc',
          ohlc: { open: 11, high: 10, low: 10, close: 12 },
        }),
      ),
    ).toEqual({ type: 'ignored' })
  })
})

describe('bar merging', () => {
  it('replaces the forming bar, appends a new bar, and ignores an old unknown bar', () => {
    const first = bar(1_000, 10)
    const forming = bar(2_000, 11)
    expect(mergeChartBar([first], forming)).toEqual([first, forming])
    expect(mergeChartBar([first, forming], bar(2_000, 12))).toEqual([first, bar(2_000, 12)])
    expect(mergeChartBar([first], bar(500, 9))).toEqual([first])
    expect(mergeChartBar([first, forming], bar(1_000, 13))).toEqual([bar(1_000, 13), forming])
  })

  it('keeps only the newest bars when trimming', () => {
    const bars = mergeChartBars([], [bar(1_000, 10), bar(2_000, 11), bar(3_000, 12)], 2)
    expect(bars.map((item) => item.openTime)).toEqual([2_000, 3_000])
  })
})
