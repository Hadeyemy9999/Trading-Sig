import Link from 'next/link'
import type { DeliveryView } from '@/features/alerts/queries'
import type { Signal } from '@/features/signals/types'
import { formatUtc } from '@/lib/format'
import { DeliveryStatusList } from './delivery-status-list'
import { SignalTicket } from './signal-ticket'

export function DispatchPanel({
  signal,
  deliveries,
  nextCheckAt,
}: {
  signal: Signal | null
  deliveries: DeliveryView[]
  nextCheckAt: Date
}) {
  const nextCheck = formatUtc(nextCheckAt, 'time')

  if (!signal) {
    return (
      <section
        aria-label="Latest signal"
        className="rounded-[4px] bg-ink p-4 text-surface min-[900px]:p-6"
      >
        <div className="rounded-[4px] bg-surface p-5 text-ink min-[900px]:max-w-xl">
          <h2 className="font-display text-xl leading-[1.25] font-semibold tracking-[-0.02em]">
            No signal yet.
          </h2>
          <p className="mt-2 text-base leading-[1.55] text-muted">
            Bellwether checks again about {nextCheck}. A signal appears here when a
            1-minute bar closes with a fresh EMA 15 × EMA 50 crossover.
          </p>
          <Link
            href="/alerts"
            className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-cobalt underline underline-offset-4 transition-colors hover:text-ink"
          >
            Set Up Alerts
          </Link>
        </div>
      </section>
    )
  }

  return (
    <section
      aria-label="Latest signal and delivery"
      className="rounded-[4px] bg-ink p-4 text-surface min-[900px]:p-6"
    >
      <div className="grid gap-6 min-[900px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] min-[900px]:gap-8">
        <div className="ticket-reveal min-w-0">
          <SignalTicket signal={signal} />
        </div>
        <DeliveryStatusList deliveries={deliveries} />
      </div>
    </section>
  )
}
