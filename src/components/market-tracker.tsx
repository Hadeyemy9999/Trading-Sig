'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CandlestickChart } from './candlestick-chart'
import { SignalBox } from './signal-box'
import { TradeJournal } from './trade-journal'
import {
  DEFAULT_INSTRUMENT,
  MARKET_INSTRUMENTS,
} from '@/features/market/instruments'
import {
  CHART_TIMEFRAMES,
  timeframeLabel,
  timeframeShort,
  type ChartTimeframe,
} from '@/features/market/timeframes'
import {
  DERIV_STREAM_URL,
  candleStreamRequest,
  mergeChartBar,
  mergeChartBars,
  parseDerivStreamMessage,
  type ChartBar,
} from '@/features/market/deriv-stream'
import { describeLiveStrategy, type LiveStrategySnapshot } from '@/features/signals/live-strategy'
import { ACTIVE_STRATEGY, ACTIVE_STRATEGY_CONFIG } from '@/features/signals/registry'
import type { TrackerSignal } from '@/features/signals/tracker'
import { formatQuote, formatTradeDirection } from '@/lib/format'

type FeedStatus = 'connecting' | 'live' | 'closed' | 'offline'

const STATUS_TEXT: Record<FeedStatus, string> = {
  connecting: 'Connecting to live feed…',
  live: 'Live',
  closed: 'Market closed. Live candles return when this market reopens.',
  offline: 'Live feed offline. Reconnecting…',
}

const STATUS_DOT: Record<FeedStatus, string> = {
  connecting: 'bg-muted',
  live: 'bg-long',
  closed: 'bg-amber',
  offline: 'bg-short',
}

const CLOSED_RETRY_MS = 60_000
const REFRESH_MS = 30_000

type Banner = { tone: 'long' | 'short' | 'neutral'; title: string; detail: string }

function buildBanner(
  timeframe: ChartTimeframe,
  instrument: string,
  snapshot: LiveStrategySnapshot | null,
  status: FeedStatus,
  nowMs: number,
): Banner {
  if (timeframe !== ACTIVE_STRATEGY.timeframe) {
    return {
      tone: 'neutral',
      title: `Signals print on ${timeframeShort(ACTIVE_STRATEGY.timeframe)} bars`,
      detail: `This ${timeframeShort(timeframe)} chart is for reference only.`,
    }
  }

  if (status === 'closed') {
    return {
      tone: 'neutral',
      title: 'Market closed',
      detail: 'Bellwether resumes the crossover check when candles return.',
    }
  }

  if (!snapshot) {
    return {
      tone: 'neutral',
      title: 'Waiting for live candles',
      detail: 'The crossover check needs closed 1M bars first.',
    }
  }

  if (snapshot.state === 'warming_up') {
    return {
      tone: 'neutral',
      title: `Loading closed ${timeframeShort(timeframe)} bars`,
      detail: `${snapshot.closedBars} of ${snapshot.minBars} needed.`,
    }
  }

  const candidate = snapshot.candidate
  if (candidate) {
    const label = formatTradeDirection(candidate.direction)
    const relation = candidate.direction === 'long' ? '>' : '<'
    const title = `${label} ${instrument} @ ${formatQuote(candidate.entryPrice)}`
    if (snapshot.entryWindowEndsAt !== null && nowMs < snapshot.entryWindowEndsAt) {
      const left = Math.max(1, Math.ceil((snapshot.entryWindowEndsAt - nowMs) / 60_000))
      return {
        tone: candidate.direction,
        title,
        detail: `EMA 15 ${relation} EMA 50 · Entry window: ${left}m left`,
      }
    }
    if (snapshot.tradeEndsAt !== null && nowMs < snapshot.tradeEndsAt) {
      const left = Math.max(1, Math.ceil((snapshot.tradeEndsAt - nowMs) / 60_000))
      return {
        tone: candidate.direction,
        title,
        detail: `EMA 15 ${relation} EMA 50 · Entry closed · Trade window: ${left}m left`,
      }
    }
    return {
      tone: candidate.direction,
      title,
      detail: `EMA 15 ${relation} EMA 50 · Signal window finished`,
    }
  }

  return {
    tone: 'neutral',
    title: 'No fresh crossover',
    detail: 'Waiting for EMA 15 to cross EMA 50 on a closed 1M bar.',
  }
}

function MarketFeed({
  instrument,
  timeframe,
}: {
  instrument: string
  timeframe: ChartTimeframe
}) {
  const config = ACTIVE_STRATEGY_CONFIG
  const request = useMemo(
    () => candleStreamRequest(instrument, timeframe),
    [instrument, timeframe],
  )
  const [bars, setBars] = useState<ChartBar[]>([])
  const [status, setStatus] = useState<FeedStatus>('connecting')
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!request) return

    let disposed = false
    let socket: WebSocket | null = null
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    let failures = 0

    const scheduleRetry = (closedMarket = false) => {
      if (disposed) return
      failures += 1
      const delay = closedMarket
        ? CLOSED_RETRY_MS
        : Math.min(1000 * 2 ** (failures - 1), 15000)
      retryTimer = setTimeout(connect, delay)
    }

    const connect = () => {
      if (disposed) return
      try {
        socket = new WebSocket(DERIV_STREAM_URL)
      } catch {
        setStatus('offline')
        scheduleRetry()
        return
      }

      socket.addEventListener('open', () => {
        if (disposed) return
        try {
          socket?.send(request)
        } catch {
          socket?.close()
        }
      })

      socket.addEventListener('message', (event) => {
        if (disposed || typeof event.data !== 'string') return
        const parsed = parseDerivStreamMessage(event.data)
        if (parsed.type === 'candles') {
          if (parsed.bars.length > 0) {
            setBars((previous) => mergeChartBars(previous, parsed.bars))
          }
          failures = 0
          setNowMs(Date.now())
          setStatus('live')
        } else if (parsed.type === 'update') {
          setBars((previous) => mergeChartBar(previous, parsed.bar))
          failures = 0
          setNowMs(Date.now())
          setStatus('live')
        } else if (parsed.type === 'error') {
          if (parsed.code === 'MarketIsClosed') {
            setNowMs(Date.now())
            setStatus('closed')
          }
        }
      })

      socket.addEventListener('error', () => {
        if (disposed) return
        try {
          socket?.close()
        } catch {
          // The socket is already closed; the close handler schedules a retry.
        }
      })

      socket.addEventListener('close', () => {
        if (disposed) return
        setStatus('offline')
        scheduleRetry()
      })
    }

    connect()

    return () => {
      disposed = true
      if (retryTimer) clearTimeout(retryTimer)
      if (socket) {
        try {
          socket.close()
        } catch {
          // The socket is already closed on unmount.
        }
      }
    }
  }, [attempt, request])

  const snapshot = useMemo(
    () => (bars.length > 0 ? describeLiveStrategy(bars, nowMs, instrument) : null),
    [bars, instrument, nowMs],
  )
  const lastBar = bars.at(-1) ?? null
  const banner = buildBanner(timeframe, instrument, snapshot, status, nowMs)

  const bannerTone =
    banner.tone === 'long'
      ? 'border-long/50 bg-long/10'
      : banner.tone === 'short'
        ? 'border-short/50 bg-short/10'
        : 'border-line bg-surface'
  const bannerTitleTone =
    banner.tone === 'long' ? 'text-long' : banner.tone === 'short' ? 'text-short' : 'text-ink'

  return (
    <div className="space-y-3">
      <div
        role="status"
        aria-live="polite"
        className={`rounded-[4px] border px-4 py-3 ${bannerTone}`}
      >
        <p className={`font-display text-lg leading-[1.25] font-semibold ${bannerTitleTone}`}>
          {banner.title}
        </p>
        <p className="mt-0.5 text-sm leading-[1.45] text-muted">{banner.detail}</p>
      </div>

      <div className="rounded-[4px] border border-line bg-surface p-4 min-[900px]:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-2 text-sm leading-[1.4]">
            <span className="font-semibold text-ink">{instrument}</span>
            <span className="text-muted">
              {timeframeShort(timeframe)} bars · {timeframeLabel(timeframe)} · UTC
            </span>
          </div>
          <div className="flex flex-col items-end gap-1">
            {lastBar ? (
              <p className="font-display text-[24px] leading-[1.1] font-semibold tabular-nums text-ink">
                {formatQuote(lastBar.close)}
              </p>
            ) : null}
            <p
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 text-xs leading-[1.4] text-muted"
            >
              <span
                aria-hidden="true"
                className={`inline-block size-2 shrink-0 rounded-full ${STATUS_DOT[status]}`}
              />
              <span>
                {STATUS_TEXT[status]}
                {status === 'offline' || status === 'closed' ? (
                  <button
                    type="button"
                    onClick={() => setAttempt((value) => value + 1)}
                    className="ml-2 min-h-6 font-semibold text-cobalt underline underline-offset-4 hover:text-ink"
                  >
                    Retry now
                  </button>
                ) : null}
              </span>
            </p>
          </div>
        </div>

        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs leading-[1.4] text-muted">
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-0 w-4 border-t-2 border-long" />
            Candle up
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-0 w-4 border-t-2 border-short" />
            Candle down
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-0.5 w-4 bg-[#d99a00]" />
            EMA {config.fastPeriod} (yellow)
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-0.5 w-4 bg-cobalt" />
            EMA {config.slowPeriod} (blue)
          </li>
        </ul>

        {bars.length > 0 ? (
          <CandlestickChart
            instrument={instrument}
            timeframe={timeframe}
            bars={bars}
            fastPeriod={config.fastPeriod}
            slowPeriod={config.slowPeriod}
          />
        ) : (
          <p className="py-16 text-center text-sm leading-[1.45] text-muted">
            {status === 'closed'
              ? `${instrument} is closed, so there are no live candles yet. The chart fills in when the market opens.`
              : status === 'offline'
                ? 'No candles yet. Bellwether will retry the live feed.'
                : 'Loading live candles…'}
          </p>
        )}
      </div>
    </div>
  )
}

export function MarketTracker({
  signals,
  initialNowMs,
}: {
  signals: TrackerSignal[]
  initialNowMs: number
}) {
  const router = useRouter()
  const [instrument, setInstrument] = useState(DEFAULT_INSTRUMENT)
  const [timeframe, setTimeframe] = useState<ChartTimeframe>('1m')
  const [nowMs, setNowMs] = useState(initialNowMs)

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 5000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    const timer = setInterval(() => router.refresh(), REFRESH_MS)
    return () => clearInterval(timer)
  }, [router])

  return (
    <section aria-labelledby="tracker-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="tracker-heading"
            className="font-display text-xl leading-[1.25] font-semibold tracking-[-0.02em]"
          >
            Market Tracker
          </h2>
          <p className="mt-1 text-sm leading-[1.45] text-muted">
            Live candles and EMA {ACTIVE_STRATEGY_CONFIG.fastPeriod} × EMA{' '}
            {ACTIVE_STRATEGY_CONFIG.slowPeriod} crossover signals across{' '}
            {MARKET_INSTRUMENTS.length} pairs.
          </p>
        </div>
        <Link
          href="/strategy"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-cobalt underline underline-offset-4 transition-colors hover:text-ink"
        >
          View Strategy
        </Link>
      </div>

      <div
        role="group"
        aria-label="Trading pair"
        className="flex gap-1 overflow-x-auto border-b border-line pb-1"
      >
        {MARKET_INSTRUMENTS.map((item) => {
          const selected = item.instrument === instrument
          const latest = signals.find((signal) => signal.instrument === item.instrument)
          return (
            <button
              key={item.instrument}
              type="button"
              aria-pressed={selected}
              onClick={() => setInstrument(item.instrument)}
              className={`flex min-h-11 items-center gap-1.5 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors ${
                selected
                  ? 'border-amber text-ink'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              {item.instrument}
              {latest ? (
                <span
                  aria-hidden="true"
                  title={`Latest: ${latest.direction === 'long' ? 'BUY' : 'SELL'}`}
                  className={`text-[10px] font-semibold ${
                    latest.direction === 'long' ? 'text-long' : 'text-short'
                  }`}
                >
                  {latest.direction === 'long' ? '▲' : '▼'}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Timeframe"
          className="inline-flex rounded-[4px] border border-line bg-surface p-0.5"
        >
          {CHART_TIMEFRAMES.map((item) => {
            const selected = item === timeframe
            return (
              <button
                key={item}
                type="button"
                aria-pressed={selected}
                onClick={() => setTimeframe(item)}
                className={`min-h-9 px-3 text-sm font-semibold transition-colors ${
                  selected
                    ? 'rounded-[2px] bg-ink text-surface'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {timeframeShort(item)}
              </button>
            )
          })}
        </div>
        <p className="text-sm leading-[1.4] text-muted">
          Entry timeframe: {timeframeShort(ACTIVE_STRATEGY.timeframe)} (primary)
        </p>
      </div>

      <MarketFeed key={`${instrument}-${timeframe}`} instrument={instrument} timeframe={timeframe} />

      <div className="grid gap-4 min-[1000px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <SignalBox signals={signals} nowMs={nowMs} />
        <aside className="min-w-0 rounded-[4px] border border-line bg-surface p-5">
          <p className="text-xs leading-[1.4] font-semibold tracking-wide text-muted uppercase">
            Strategy
          </p>
          <h3 className="mt-1 font-display text-xl leading-[1.25] font-semibold tracking-[-0.02em]">
            EMA {ACTIVE_STRATEGY_CONFIG.fastPeriod} × EMA{' '}
            {ACTIVE_STRATEGY_CONFIG.slowPeriod} Crossover
          </h3>
          <p className="mt-2 text-sm leading-[1.5] text-muted">
            {timeframeShort(ACTIVE_STRATEGY.timeframe)} closed bars ·{' '}
            {ACTIVE_STRATEGY_CONFIG.durationMinutes}-minute trade · fresh cross only
          </p>
          <p className="mt-3 text-sm leading-[1.5] text-ink">
            Bellwether checks all {ACTIVE_STRATEGY.instruments.length} pairs every minute. One
            signal prints when the yellow EMA crosses the blue EMA.
          </p>
          <Link
            href="/strategy"
            className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-cobalt underline underline-offset-4 transition-colors hover:text-ink"
          >
            Open Strategy Page
          </Link>
        </aside>
      </div>

      <TradeJournal signals={signals} />
    </section>
  )
}
