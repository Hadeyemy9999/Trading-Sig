import Link from 'next/link'
import type { DeliveryState, DeliveryView } from '@/features/alerts/queries'

export const DELIVERY_STATE_LABELS: Record<DeliveryState, string> = {
  not_set_up: 'Not Set Up',
  off: 'Off',
  not_sent: 'Not Sent',
  pending: 'Waiting',
  sending: 'Sending',
  sent: 'Sent',
  delivered: 'Delivered',
  failed: 'Failed',
}

const STATE_MARKS: Record<DeliveryState, string> = {
  not_set_up: '–',
  off: '–',
  not_sent: '◌',
  pending: '○',
  sending: '○',
  sent: '✓',
  delivered: '✓',
  failed: '✕',
}

const CHANNEL_LABELS: Record<DeliveryView['channel'], string> = {
  telegram: 'Telegram',
  sms: 'SMS',
}

export function deliveryStateLabel(state: DeliveryState): string {
  return DELIVERY_STATE_LABELS[state]
}

export function DeliveryStatusList({ deliveries }: { deliveries: DeliveryView[] }) {
  return (
    <div className="min-w-0">
      <h2 className="text-sm leading-[1.4] font-semibold text-surface">Delivery</h2>
      <ul className="mt-3 space-y-2">
        {deliveries.map((delivery) => (
          <li
            key={delivery.channel}
            className="flex items-center justify-between gap-4 text-sm leading-[1.4]"
          >
            <span className="text-paper/75">{CHANNEL_LABELS[delivery.channel]}</span>
            <span className="flex items-center gap-2 font-medium text-surface">
              <span aria-hidden="true" className="inline-block w-4 text-center text-paper/60">
                {STATE_MARKS[delivery.state]}
              </span>
              {deliveryStateLabel(delivery.state)}
            </span>
          </li>
        ))}
      </ul>
      <Link
        href="/alerts"
        className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-amber underline underline-offset-4 transition-colors hover:text-surface"
      >
        Manage Alerts
      </Link>
      <p className="mt-3 text-sm leading-[1.4] text-paper/60">You place every trade.</p>
    </div>
  )
}
