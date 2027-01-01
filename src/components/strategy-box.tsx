import Link from 'next/link'
import { MARKET_INSTRUMENTS } from '@/features/market/instruments'
import { timeframeLabel, timeframeShort } from '@/features/market/timeframes'
import { ACTIVE_STRATEGY, ACTIVE_STRATEGY_CONFIG } from '@/features/signals/registry'

function Rule({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <li className="text-sm leading-[1.5] text-ink">
      <span className="font-semibold">{label}: </span>
      {children}
    </li>
  )
}

export function StrategyBox() {
  const config = ACTIVE_STRATEGY_CONFIG
  const pairs = MARKET_INSTRUMENTS.filter((item) =>
    ACTIVE_STRATEGY.instruments.includes(item.instrument),
  )

  return (
    <section
      aria-labelledby="strategy-heading"
      className="min-w-0 rounded-[4px] border border-line bg-surface p-5 min-[900px]:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs leading-[1.4] font-semibold tracking-wide text-muted uppercase">
          Active strategy
        </p>
        <span className="rounded-[2px] bg-paper px-2 py-1 text-xs leading-[1.4] font-semibold text-ink">
          Active
        </span>
      </div>

      <h2
        id="strategy-heading"
        className="mt-2 font-display text-2xl leading-[1.2] font-semibold tracking-[-0.02em]"
      >
        EMA {config.fastPeriod} × EMA {config.slowPeriod} Crossover
      </h2>
      <p className="mt-1 break-all font-mono text-xs leading-[1.4] text-muted">{config.version}</p>
      <p className="mt-3 max-w-[65ch] text-base leading-[1.55] text-ink">
        Bellwether watches {pairs.length} pairs on {timeframeLabel(config.timeframe)} candles. It
        prints one binary-option signal when EMA {config.fastPeriod} crosses EMA{' '}
        {config.slowPeriod} on a closed bar.
      </p>

      <dl className="mt-5 grid gap-4 border-t border-dotted border-line pt-4 min-[640px]:grid-cols-3">
        <div>
          <dt className="text-xs leading-[1.4] font-medium text-muted">Entry timeframe</dt>
          <dd className="mt-0.5 text-base leading-[1.35] font-semibold text-ink">
            {timeframeShort(config.timeframe)} (primary)
          </dd>
        </div>
        <div>
          <dt className="text-xs leading-[1.4] font-medium text-muted">Trade duration</dt>
          <dd className="mt-0.5 text-base leading-[1.35] font-semibold text-ink">
            {config.durationMinutes} minutes
          </dd>
        </div>
        <div>
          <dt className="text-xs leading-[1.4] font-medium text-muted">Entry window</dt>
          <dd className="mt-0.5 text-base leading-[1.35] font-semibold text-ink">
            {config.entryWindowMinutes} minutes
          </dd>
        </div>
        <div>
          <dt className="text-xs leading-[1.4] font-medium text-muted">Indicator 1</dt>
          <dd className="mt-0.5 flex items-center gap-1.5 text-base leading-[1.35] font-semibold text-ink">
            <span aria-hidden="true" className="inline-block h-0.5 w-4 bg-cobalt" />
            EMA {config.slowPeriod} (close), blue
          </dd>
        </div>
        <div>
          <dt className="text-xs leading-[1.4] font-medium text-muted">Indicator 2</dt>
          <dd className="mt-0.5 flex items-center gap-1.5 text-base leading-[1.35] font-semibold text-ink">
            <span aria-hidden="true" className="inline-block h-0.5 w-4 bg-[#d99a00]" />
            EMA {config.fastPeriod} (close), yellow
          </dd>
        </div>
        <div>
          <dt className="text-xs leading-[1.4] font-medium text-muted">Monitored pairs</dt>
          <dd className="mt-0.5 text-base leading-[1.35] font-semibold text-ink">{pairs.length}</dd>
        </div>
      </dl>

      <div className="mt-5 border-t border-dotted border-line pt-4">
        <h3 className="text-xs leading-[1.4] font-semibold tracking-wide text-muted uppercase">
          Rules in use
        </h3>
        <ul className="mt-2 space-y-2">
          <Rule label="BUY trigger">
            EMA {config.fastPeriod} (yellow) crosses above EMA {config.slowPeriod} (blue) on a
            closed {timeframeShort(config.timeframe)} bar.
          </Rule>
          <Rule label="SELL trigger">
            EMA {config.fastPeriod} (yellow) crosses below EMA {config.slowPeriod} (blue) on a
            closed {timeframeShort(config.timeframe)} bar.
          </Rule>
          <Rule label="Crossover gate">
            One signal prints at the fresh cross. No repeat signal while the EMAs stay crossed.
          </Rule>
          <Rule label="Trade duration">
            {config.durationMinutes} minutes ({config.durationMinutes} one-minute candles).
          </Rule>
          <Rule label="Entry window">
            {config.entryWindowMinutes} minutes after the bar closes. After that the signal is
            marked as finished or running.
          </Rule>
          <Rule label="Scan">
            Every minute after each closed {timeframeShort(config.timeframe)} bar. Signals use
            closed bars only.
          </Rule>
        </ul>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-dotted border-line pt-4">
        <Link
          href="/watch"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-cobalt underline underline-offset-4 transition-colors hover:text-ink"
        >
          Open Market Tracker
        </Link>
        <Link
          href="/alerts"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-cobalt underline underline-offset-4 transition-colors hover:text-ink"
        >
          Set Up Alerts
        </Link>
      </div>
    </section>
  )
}
