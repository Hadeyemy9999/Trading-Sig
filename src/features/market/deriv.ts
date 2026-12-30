import { z } from 'zod'
import type { Bar } from '@/features/signals/types'
import { MarketDataError, type MarketDataProvider } from './provider'

export { MarketDataError } from './provider'

export const DERIV_PUBLIC_URL = 'wss://api.derivws.com/trading/v1/options/ws/public'

const DERIV_SYMBOLS: Record<string, string> = {
  'XAU/USD': 'frxXAUUSD',
}
const BAR_MS = 3_600_000
const DEFAULT_TIMEOUT_MS = 10_000
const REQUEST_ID = 1

export type DerivSocket = {
  addEventListener(type: string, listener: (event: unknown) => void): void
  send(data: string): void
  close(): void
}

export type DerivSocketFactory = (url: string) => DerivSocket

const candleSchema = z.object({
  epoch: z.number().int().positive(),
  open: z.number().positive(),
  high: z.number().positive(),
  low: z.number().positive(),
  close: z.number().positive(),
})

type DerivCandle = z.infer<typeof candleSchema>

export type DerivProviderConfig = {
  url?: string
  webSocketFactory?: DerivSocketFactory
  timeoutMs?: number
}

function defaultWebSocketFactory(url: string): DerivSocket {
  return new WebSocket(url) as unknown as DerivSocket
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function normalizeDerivCandles(values: unknown[], now: Date): Bar[] {
  const byEpoch = new Map<number, DerivCandle>()

  for (const value of values) {
    const parsed = candleSchema.safeParse(value)
    if (!parsed.success) throw new MarketDataError('invalid', 'Invalid market data')
    byEpoch.set(parsed.data.epoch, parsed.data)
  }

  return [...byEpoch.values()]
    .sort((left, right) => left.epoch - right.epoch)
    .map((candle) => ({
      openTime: new Date(candle.epoch * 1000),
      open: String(candle.open),
      high: String(candle.high),
      low: String(candle.low),
      close: String(candle.close),
    }))
    .filter((bar) => bar.openTime.getTime() + BAR_MS <= now.getTime())
}

export function createDerivProvider(config: DerivProviderConfig = {}): MarketDataProvider {
  const url = config.url ?? DERIV_PUBLIC_URL
  const webSocketFactory = config.webSocketFactory ?? defaultWebSocketFactory
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS

  return {
    name: 'deriv_public',
    async fetchClosedBars(instrument, timeframe, now) {
      if (timeframe !== '1h') throw new MarketDataError('invalid', 'Unsupported market request')
      if (Number.isNaN(now.getTime())) throw new MarketDataError('invalid', 'Unsupported market request')

      const symbol = DERIV_SYMBOLS[instrument]
      if (!symbol) throw new MarketDataError('invalid', 'Unsupported market request')

      return new Promise<Bar[]>((resolve, reject) => {
        let socket: DerivSocket
        try {
          socket = webSocketFactory(url)
        } catch {
          reject(new MarketDataError('network', 'Market data request failed'))
          return
        }

        let settled = false

        const finish = (error: MarketDataError | null, bars?: Bar[]) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          try {
            socket.close()
          } catch {
            // The socket is already closed or unusable; the outcome is settled.
          }
          if (error) reject(error)
          else resolve(bars ?? [])
        }

        const timer = setTimeout(() => {
          finish(new MarketDataError('network', 'Market data request timed out'))
        }, timeoutMs)

        socket.addEventListener('open', () => {
          if (settled) return
          try {
            socket.send(
              JSON.stringify({
                ticks_history: symbol,
                adjust_start_time: 1,
                count: 120,
                end: 'latest',
                granularity: 3600,
                style: 'candles',
                req_id: REQUEST_ID,
              }),
            )
          } catch {
            finish(new MarketDataError('network', 'Market data request failed'))
          }
        })

        socket.addEventListener('message', (event) => {
          if (settled) return
          try {
            const message = event as { data?: unknown } | null
            if (!message || typeof message.data !== 'string') {
              finish(new MarketDataError('network', 'Market data request failed'))
              return
            }

            const parsed: unknown = JSON.parse(message.data)
            if (!isRecord(parsed)) {
              finish(new MarketDataError('network', 'Market data request failed'))
              return
            }
            if (parsed.error) {
              finish(new MarketDataError('provider', 'Market data provider returned an error'))
              return
            }
            if (parsed.msg_type === 'candles' && Array.isArray(parsed.candles)) {
              const bars = normalizeDerivCandles(parsed.candles, now)
              finish(null, bars)
              return
            }

            finish(new MarketDataError('network', 'Market data request failed'))
          } catch (error) {
            finish(
              error instanceof MarketDataError
                ? error
                : new MarketDataError('network', 'Market data request failed'),
            )
          }
        })

        socket.addEventListener('error', () => {
          finish(new MarketDataError('network', 'Market data request failed'))
        })

        socket.addEventListener('close', () => {
          finish(new MarketDataError('network', 'Market data request failed'))
        })
      })
    },
  }
}
