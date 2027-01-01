import type { DeliveryView } from '@/features/alerts/queries'
import { timeframeShort } from '@/features/market/timeframes'
import { describeSignalStrategy, formatBarClose } from '@/features/signals/format'
import { getStrategy } from '@/features/signals/registry'
import type { Signal } from '@/features/signals/types'
import { formatQuote, formatTradeDirection } from '@/lib/format'
import { deliveryStateLabel } from './delivery-status-list'

const HEADERS = [
  'Pair',
  'Strategy',
  'Bar closed',
  'Direction',
  'Entry',
  'Duration',
  'Telegram',
  'SMS',
] as const

function deliveryCell(views: DeliveryView[] | undefined, channel: 'telegram' | 'sms'): string {
  const view = views?.find((item) => item.channel === channel)
  return deliveryStateLabel(view?.state ?? 'not_set_up')
}

function durationCell(signal: Signal): string {
  const duration = getStrategy(signal.strategyVersion)?.durationMinutes
  return duration === undefined ? '—' : `${duration} min`
}

export function SignalTable({
  signals,
  deliveriesBySignal,
  caption,
  emptyMessage,
}: {
  signals: Signal[]
  deliveriesBySignal: Record<string, DeliveryView[]>
  caption: string
  emptyMessage?: string
}) {
  if (signals.length === 0) {
    return (
      <p className="rounded-[4px] border-t border-line bg-surface px-4 py-5 text-sm leading-[1.55] text-muted">
        {emptyMessage ?? 'Signals will collect here, newest first.'}
      </p>
    )
  }

  return (
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className="overflow-x-auto rounded-[4px] border-t border-line bg-surface"
    >
      <table className="w-full min-w-[980px] border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line">
            {HEADERS.map((header) => (
              <th
                key={header}
                scope="col"
                className="px-4 py-3 text-sm leading-[1.4] font-medium text-muted"
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {signals.map((signal) => {
            const views = deliveriesBySignal[signal.id]
            const direction = formatTradeDirection(signal.direction)
            const strategy = describeSignalStrategy(signal.strategyVersion, signal.timeframe)
            return (
              <tr key={signal.id} className="border-b border-line last:border-b-0">
                <td className="px-4 py-3 whitespace-nowrap">
                  <span className="font-semibold text-ink">{signal.instrument}</span>{' '}
                  <span className="text-xs text-muted">{timeframeShort(strategy.timeframe)}</span>
                </td>
                <td className="px-4 py-3 text-muted">{strategy.label}</td>
                <td className="px-4 py-3 whitespace-nowrap text-muted tabular-nums">
                  {formatBarClose(signal.barOpenTime, strategy.timeframe)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex rounded-[2px] border px-2 py-0.5 text-xs leading-[1.4] font-semibold ${
                      signal.direction === 'long'
                        ? 'border-long text-long'
                        : 'border-short text-short'
                    }`}
                  >
                    {direction}
                  </span>
                </td>
                <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                  {formatQuote(signal.entryPrice)}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-muted">{durationCell(signal)}</td>
                <td className="px-4 py-3 whitespace-nowrap">{deliveryCell(views, 'telegram')}</td>
                <td className="px-4 py-3 whitespace-nowrap">{deliveryCell(views, 'sms')}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
