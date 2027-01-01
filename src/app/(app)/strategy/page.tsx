import type { Metadata } from 'next'
import Link from 'next/link'
import { StrategyBox } from '@/components/strategy-box'
import { MARKET_INSTRUMENTS } from '@/features/market/instruments'
import { ACTIVE_STRATEGY } from '@/features/signals/registry'
import { requireUser } from '@/lib/auth'

export const metadata: Metadata = { title: 'Strategy' }
export const dynamic = 'force-dynamic'

export default async function StrategyPage() {
  await requireUser()
  const pairs = MARKET_INSTRUMENTS.filter((item) =>
    ACTIVE_STRATEGY.instruments.includes(item.instrument),
  )

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-[28px] leading-[1.15] font-semibold tracking-[-0.03em] min-[900px]:text-[34px] min-[900px]:leading-[1.1]">
          Strategy
        </h1>
        <p className="max-w-[65ch] text-base leading-[1.55] text-muted">
          The rules the alert worker uses on each closed 1-minute bar. All times UTC.
        </p>
      </header>

      <StrategyBox />

      <section aria-labelledby="pairs-heading" className="space-y-3">
        <h2
          id="pairs-heading"
          className="font-display text-xl leading-[1.25] font-semibold tracking-[-0.02em]"
        >
          Monitored pairs
        </h2>
        <p className="text-sm leading-[1.45] text-muted">
          {pairs.length} pairs. Every pair is checked after each 1M bar closes.
        </p>
        <ul className="grid gap-2 min-[640px]:grid-cols-2 min-[1000px]:grid-cols-3">
          {pairs.map((pair) => (
            <li
              key={pair.instrument}
              className="flex items-center justify-between gap-3 rounded-[4px] border border-line bg-surface px-3 py-2.5 text-sm"
            >
              <span className="font-semibold text-ink">{pair.instrument}</span>
              <span className="font-mono text-xs text-muted">{pair.symbol}</span>
            </li>
          ))}
        </ul>
        <Link
          href="/watch"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-cobalt underline underline-offset-4 transition-colors hover:text-ink"
        >
          Open Market Tracker
        </Link>
      </section>
    </div>
  )
}
