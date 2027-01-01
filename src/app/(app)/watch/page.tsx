import type { Metadata } from 'next'
import { DispatchPanel } from '@/components/dispatch-panel'
import { MarketTracker } from '@/components/market-tracker'
import { StatusLine } from '@/components/status-line'
import { getDeliveryViews } from '@/features/alerts/queries'
import { getLatestScanRun, listRecentSignals } from '@/features/signals/queries'
import { toTrackerSignal } from '@/features/signals/tracker'
import { requireUser } from '@/lib/auth'
import { nextScanAt } from '@/lib/time'

export const metadata: Metadata = { title: 'Watch' }
export const dynamic = 'force-dynamic'

export default async function WatchPage() {
  const user = await requireUser()
  const now = new Date()
  const [signals, scan] = await Promise.all([listRecentSignals(12), getLatestScanRun()])
  const latestSignal = signals[0] ?? null
  const deliveriesBySignal = await getDeliveryViews(
    user.id,
    latestSignal ? [latestSignal.id] : [],
  )

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-[28px] leading-[1.15] font-semibold tracking-[-0.03em] min-[900px]:text-[34px] min-[900px]:leading-[1.1]">
          Watch
        </h1>
        <StatusLine scan={scan} now={now} />
      </header>

      <MarketTracker
        signals={signals.map(toTrackerSignal)}
        initialNowMs={now.getTime()}
      />

      <DispatchPanel
        signal={latestSignal}
        deliveries={latestSignal ? (deliveriesBySignal[latestSignal.id] ?? []) : []}
        nextCheckAt={nextScanAt(now)}
      />
    </div>
  )
}
