import type { Metadata } from 'next'
import { SignalPageNav } from '@/components/signal-page-nav'
import { SignalTable } from '@/components/signal-table'
import { getDeliveryViews } from '@/features/alerts/queries'
import { parseCursor } from '@/features/signals/pagination'
import { listSignalPage } from '@/features/signals/queries'
import { requireUser } from '@/lib/auth'

export const metadata: Metadata = { title: 'Signals' }
export const dynamic = 'force-dynamic'

type SignalsPageProps = {
  searchParams: Promise<{ cursor?: string | string[] }>
}

export default async function SignalsPage({ searchParams }: SignalsPageProps) {
  const user = await requireUser()
  const { cursor: rawCursor } = await searchParams
  const cursor = parseCursor(rawCursor)
  const invalidCursor = rawCursor !== undefined && cursor === null
  const page = await listSignalPage({ cursor })
  const deliveriesBySignal = await getDeliveryViews(
    user.id,
    page.items.map((signal) => signal.id),
  )

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-[28px] leading-[1.15] font-semibold tracking-[-0.03em] min-[900px]:text-[34px] min-[900px]:leading-[1.1]">
          Signals
        </h1>
        <p className="max-w-[65ch] text-base leading-[1.55] text-muted">
          Every recorded signal, newest first. All times UTC.
        </p>
      </header>

      <SignalTable
        signals={page.items}
        deliveriesBySignal={deliveriesBySignal}
        caption="Signal history"
        emptyMessage="No signals yet. The first one will appear here after EMA 15 crosses EMA 50 on a closed 1M bar."
      />

      <SignalPageNav nextCursor={page.nextCursor} invalidCursor={invalidCursor} />
    </div>
  )
}
