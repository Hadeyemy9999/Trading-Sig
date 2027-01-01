import Link from 'next/link'
import { timeframeMs } from '@/features/market/timeframes'
import {
  describeSignalLifecycle,
  type SignalLifecycle,
  type TrackerSignal,
} from '@/features/signals/tracker'
import { formatQuote, formatTradeDirection, formatUtc } from '@/lib/format'

const STATUS_CLASS: Record<SignalLifecycle, string> = {
  upcoming: 'bg-paper text-muted',
  active: 'bg-amber text-ink',
  running: 'bg-ink text-surface',
  finished: 'bg-paper text-muted',
}

export function SignalBox({
  signals,
  nowMs,
}: {
  signals: TrackerSignal[]
  nowMs: number
}) {
  return (
    <section
      aria-labelledby="signal-box-heading"
      className="min-w-0 rounded-[4px] border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3
            id="signal-box-heading"
            className="font-display text-xl leading-[1.25] font-semibold tracking-[-0.02em]"
          >
            Signal Box
          </h3>
          <p className="mt-1 text-sm leading-[1.45] text-muted">
            Latest crossovers across all monitored pairs.
          </p>
        </div>
        <Link
          href="/signals"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-cobalt underline underline-offset-4 transition-colors hover:text-ink"
        >
          All Signals
        </Link>
      </div>

      {signals.length === 0 ? (
        <p className="mt-4 text-sm leading-[1.5] text-muted" role="status" aria-live="polite">
          No signals yet. Bellwether checks every pair after each 1M bar closes.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {signals.map((signal) => {
            const status = describeSignalLifecycle(signal, nowMs)
            const direction = formatTradeDirection(signal.direction)
            const closedAt = new Date(signal.barOpenTime + timeframeMs(signal.timeframe))
            return (
              <li key={signal.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm leading-[1.45] font-semibold text-ink">
                    {signal.instrument}{' '}
                    <span className={signal.direction === 'long' ? 'text-long' : 'text-short'}>
                      {direction}
                    </span>{' '}
                    <span className="font-normal text-muted">({signal.strategyLabel})</span>
                  </p>
                  <span
                    className={`rounded-[2px] px-2 py-0.5 text-xs leading-[1.4] font-semibold ${STATUS_CLASS[status.state]}`}
                  >
                    {status.label}
                  </span>
                </div>
                <p className="mt-1 text-sm leading-[1.45] tabular-nums text-ink">
                  Entry <strong>{formatQuote(signal.entryPrice)}</strong>
                  {' · '}
                  {signal.durationMinutes !== null
                    ? `${signal.durationMinutes} minutes`
                    : 'Duration not set'}
                  {' · '}
                  {status.detail}
                </p>
                <p className="mt-0.5 text-xs leading-[1.4] text-muted">
                  Bar closed {formatUtc(closedAt, 'datetime')}
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
