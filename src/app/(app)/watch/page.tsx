import type { Metadata } from 'next'
import Link from 'next/link'
import { DispatchPanel } from '@/components/dispatch-panel'
import { SignalTable } from '@/components/signal-table'
import { StatusLine } from '@/components/status-line'
import { getDeliveryViews } from '@/features/alerts/queries'
import { getLatestScanRun, listRecentSignals } from '@/features/signals/queries'
import { requireUser } from '@/lib/auth'
import { nextScanAt } from '@/lib/time'

export const metadata: Metadata = { title: 'Watch' }
export const dynamic = 'force-dynamic'

export default async function WatchPage() {
  const user = await requireUser()
  const now = new Date()
  const [signals, scan] = await Promise.all([listRecentSignals(8), getLatestScanRun()])
  const deliveriesBySignal = await getDeliveryViews(
    user.id,
    signals.map((signal) => signal.id),
  )
  const latestSignal = signals[0] ?? null

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-[28px] leading-[1.15] font-semibold tracking-[-0.03em] min-[900px]:text-[34px] min-[900px]:leading-[1.1]">
          Watch
        </h1>
        <StatusLine scan={scan} now={now} />
      </header>

      <DispatchPanel
        signal={latestSignal}
        deliveries={latestSignal ? (deliveriesBySignal[latestSignal.id] ?? []) : []}
        nextCheckAt={nextScanAt(now)}
      />

      <section aria-labelledby="recent-signals-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2
            id="recent-signals-heading"
            className="font-display text-xl leading-[1.25] font-semibold tracking-[-0.02em]"
          >
            Recent Signals
          </h2>
          <Link
            href="/signals"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-cobalt underline underline-offset-4 transition-colors hover:text-ink"
          >
            All Signals
          </Link>
        </div>
        <SignalTable
          signals={signals}
          deliveriesBySignal={deliveriesBySignal}
          caption="Recent signals"
        />
      </section>
    </div>
  )
}
