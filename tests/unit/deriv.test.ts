import { describe, expect, it } from 'vitest'
import { createDerivProvider, DERIV_PUBLIC_URL, MarketDataError, normalizeDerivCandles } from '@/features/market/deriv'
import type { DerivSocket, DerivSocketFactory } from '@/features/market/deriv'

const now = new Date('2026-12-29T14:30:00Z')
const epoch = (iso: string) => Date.parse(iso) / 1000
const candle = (openTime: string, close: number) => ({ epoch: epoch(openTime), open: 100, high: 104, low: 99, close })

class FakeSocket implements DerivSocket {
  sent: string[] = []
  closed = false
  private listeners = new Map<string, Array<(event: unknown) => void>>()

  addEventListener(type: string, listener: (event: unknown) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener])
  }

  send(data: string) {
    this.sent.push(data)
  }

  close() {
    this.closed = true
  }

  emit(type: string, event: unknown = {}) {
    for (const listener of this.listeners.get(type) ?? []) listener(event)
  }
}

function setup(timeoutMs?: number) {
  const socket = new FakeSocket()
  let requestedUrl = ''
  const webSocketFactory: DerivSocketFactory = (url) => {
    requestedUrl = url
    return socket
  }
  const provider = createDerivProvider({ webSocketFactory, timeoutMs })
  return { provider, socket, requestedUrl: () => requestedUrl }
}

describe('normalizeDerivCandles', () => {
  it('drops the forming 1-hour bar, dedupes, and sorts oldest first', () => {
    const bars = normalizeDerivCandles(
      [candle('2026-12-29T14:00:00Z', 104), candle('2026-12-29T12:00:00Z', 101), candle('2026-12-29T13:00:00Z', 102), candle('2026-12-29T13:00:00Z', 103)],
      now,
      '1h',
    )
    expect(bars.map((bar) => [bar.openTime.toISOString(), bar.close])).toEqual([
      ['2026-12-29T12:00:00.000Z', '101'],
      ['2026-12-29T13:00:00.000Z', '103'],
    ])
  })

  it('uses the 1-minute bar length for 1m candles', () => {
    const bars = normalizeDerivCandles(
      [candle('2026-12-29T14:28:00Z', 101), candle('2026-12-29T14:29:00Z', 102), candle('2026-12-29T14:30:00Z', 103)],
      now,
      '1m',
    )
    expect(bars.map((bar) => [bar.openTime.toISOString(), bar.close])).toEqual([
      ['2026-12-29T14:28:00.000Z', '101'],
      ['2026-12-29T14:29:00.000Z', '102'],
    ])
  })

  it('rejects a malformed row instead of guessing', () => {
    expect(() => normalizeDerivCandles([{ epoch: epoch('2026-12-29T13:00:00Z'), close: 'oops' }], now)).toThrow(MarketDataError)
  })
})

describe('createDerivProvider', () => {
  it('sends a public 1-minute candle request for EUR/USD and returns closed bars', async () => {
    const { provider, socket, requestedUrl } = setup()
    const pending = provider.fetchClosedBars('EUR/USD', '1m', now)
    await Promise.resolve()
    socket.emit('open')

    expect(requestedUrl()).toBe(DERIV_PUBLIC_URL)
    expect(requestedUrl()).not.toContain('apikey')
    expect(JSON.parse(socket.sent[0] ?? '{}')).toMatchObject({
      ticks_history: 'frxEURUSD',
      adjust_start_time: 1,
      count: 120,
      end: 'latest',
      granularity: 60,
      style: 'candles',
      req_id: 1,
    })

    socket.emit('message', { data: JSON.stringify({ msg_type: 'candles', req_id: 1, candles: [candle('2026-12-29T14:29:00Z', 102)] }) })
    await expect(pending).resolves.toEqual([
      { openTime: new Date('2026-12-29T14:29:00Z'), open: '100', high: '104', low: '99', close: '102' },
    ])
    expect(socket.closed).toBe(true)
  })

  it('supports another monitored pair and timeframe', async () => {
    const { provider, socket } = setup()
    const pending = provider.fetchClosedBars('XAU/USD', '1h', now)
    await Promise.resolve()
    socket.emit('open')
    expect(JSON.parse(socket.sent[0] ?? '{}')).toMatchObject({
      ticks_history: 'frxXAUUSD',
      granularity: 3600,
    })
    socket.emit('message', { data: JSON.stringify({ msg_type: 'candles', req_id: 1, candles: [] }) })
    await expect(pending).resolves.toEqual([])
  })

  it('rejects an unsupported instrument before it connects', async () => {
    const socket = new FakeSocket()
    const provider = createDerivProvider({ webSocketFactory: () => socket })
    await expect(provider.fetchClosedBars('NOPE/USD', '1m', now)).rejects.toMatchObject({ code: 'invalid' })
    expect(socket.sent).toHaveLength(0)
  })

  it('maps a provider error frame to a safe typed error', async () => {
    const { provider, socket } = setup()
    const pending = provider.fetchClosedBars('EUR/USD', '1m', now)
    await Promise.resolve()
    socket.emit('open')
    socket.emit('message', { data: JSON.stringify({ error: { code: 'RateLimit', message: 'Rate limit exceeded' }, msg_type: 'ticks_history', req_id: 1 }) })
    await expect(pending).rejects.toMatchObject({ code: 'provider' })
    expect(socket.closed).toBe(true)
  })

  it('maps a socket error to a network error', async () => {
    const { provider, socket } = setup()
    const pending = provider.fetchClosedBars('EUR/USD', '1m', now)
    await Promise.resolve()
    socket.emit('error', new Error('connection failed'))
    await expect(pending).rejects.toMatchObject({ code: 'network' })
  })

  it('times out when the feed does not answer', async () => {
    const { provider, socket } = setup(10)
    const pending = provider.fetchClosedBars('EUR/USD', '1m', now)
    await Promise.resolve()
    socket.emit('open')
    await expect(pending).rejects.toMatchObject({ code: 'network' })
    expect(socket.closed).toBe(true)
  })
})
