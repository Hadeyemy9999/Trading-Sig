import type { DeliveryView } from '@/features/alerts/queries'
import { formatBarClose } from '@/features/signals/format'
import type { Signal } from '@/features/signals/types'
import { formatDirection, formatPrice } from '@/lib/format'
import { deliveryStateLabel } from './delivery-status-list'

const HEADERS = ['Bar closed', 'Direction', 'Entry', 'Stop', 'Target', 'Telegram', 'SMS'] as const

function deliveryCell(views: DeliveryView[] | undefined, channel: 'telegram' | 'sms'): string {
  const view = views?.find((item) => item.channel === channel)
  return deliveryStateLabel(view?.state ?? 'not_set_up')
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
      <table className="w-full min-w-[760px] border-collapse text-left text-sm">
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
            const direction = formatDirection(signal.direction)
            return (
              <tr key={signal.id} className="border-b border-line last:border-b-0">
                <td className="px-4 py-3 whitespace-nowrap text-muted tabular-nums">
                  {formatBarClose(signal.barOpenTime)}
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
                  {formatPrice(signal.entryPrice)}
                </td>
                <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                  {formatPrice(signal.stopPrice)}
                </td>
                <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                  {formatPrice(signal.targetPrice)}
                </td>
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
