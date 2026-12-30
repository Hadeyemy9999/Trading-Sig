import { formatBarClose } from '@/features/signals/format'
import type { Signal } from '@/features/signals/types'
import { formatDirection, formatPrice } from '@/lib/format'

export function SignalTicket({ signal }: { signal: Signal }) {
  const direction = formatDirection(signal.direction)
  const isLong = signal.direction === 'long'

  return (
    <section
      aria-labelledby="signal-ticket-heading"
      className={`ticket ${isLong ? 'ticket-long' : 'ticket-short'} min-w-0 rounded-[4px] p-5 pl-7 text-ink min-[900px]:p-6 min-[900px]:pl-8`}
    >
      <h2
        id="signal-ticket-heading"
        className="font-display text-xl leading-[1.25] font-semibold tracking-[-0.02em]"
      >
        {signal.instrument} {direction} signal
      </h2>

      <div className="mt-4 flex flex-wrap items-baseline gap-x-2 text-sm leading-[1.4]">
        <span className="font-semibold text-ink">{signal.instrument}</span>
        <span className="text-muted">1-hour bars</span>
      </div>

      <p
        aria-hidden="true"
        className={`mt-3 inline-block -rotate-2 rounded-[2px] border-2 px-3 py-1 font-display text-[56px] leading-[0.9] font-semibold tracking-[-0.02em] uppercase min-[900px]:text-[72px] ${
          isLong ? 'border-long text-long' : 'border-short text-short'
        }`}
      >
        {direction.toUpperCase()}
      </p>

      <p className="mt-3 text-base leading-[1.55]">Breakout at {formatPrice(signal.entryPrice)}</p>

      <dl className="mt-5 grid grid-cols-3 gap-3">
        <div>
          <dt className="text-sm leading-[1.4] font-medium text-muted">Entry</dt>
          <dd className="mt-1 font-display text-[22px] leading-[1.15] font-semibold tabular-nums min-[900px]:text-[28px] min-[900px]:leading-[1.1]">
            {formatPrice(signal.entryPrice)}
          </dd>
        </div>
        <div>
          <dt className="text-sm leading-[1.4] font-medium text-muted">Stop</dt>
          <dd className="mt-1 font-display text-[22px] leading-[1.15] font-semibold tabular-nums min-[900px]:text-[28px] min-[900px]:leading-[1.1]">
            {formatPrice(signal.stopPrice)}
          </dd>
        </div>
        <div>
          <dt className="text-sm leading-[1.4] font-medium text-muted">Target</dt>
          <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-display text-[22px] leading-[1.15] font-semibold tabular-nums min-[900px]:text-[28px] min-[900px]:leading-[1.1]">
            <span>{formatPrice(signal.targetPrice)}</span>
            <span className="rounded-[2px] bg-amber px-1.5 py-0.5 font-body text-xs leading-[1.4] font-semibold text-ink">
              2R
            </span>
          </dd>
        </div>
      </dl>

      <div className="mt-5 border-t border-dotted border-muted/60 pt-3">
        <p className="text-sm leading-[1.4] text-muted">Bar closed {formatBarClose(signal.barOpenTime)}</p>
        <p className="mt-2 text-sm leading-[1.4] text-muted">
          Signal only. Check your broker before you trade.
        </p>
      </div>
    </section>
  )
}
