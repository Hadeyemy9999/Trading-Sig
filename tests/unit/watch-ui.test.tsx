import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DeliveryStatusList } from '@/components/delivery-status-list'
import { DispatchPanel } from '@/components/dispatch-panel'
import { SignalTable } from '@/components/signal-table'
import { SignalTicket } from '@/components/signal-ticket'
import { StatusLine } from '@/components/status-line'
import type { DeliveryState, DeliveryView } from '@/features/alerts/queries'
import type { Signal } from '@/features/signals/types'

afterEach(cleanup)

const signal: Signal = {
  id: 'signal-1',
  seq: 1,
  instrument: 'XAU/USD',
  timeframe: '1h',
  strategyVersion: 'xauusd-1h-donchian-20-ema50-atr14-v1',
  barOpenTime: new Date('2026-12-29T13:00:00Z'),
  direction: 'long',
  entryPrice: '2341.2',
  stopPrice: '2326.8',
  targetPrice: '2370',
  atr: '9.6',
  createdAt: new Date('2026-12-29T13:00:05Z'),
}

describe('SignalTicket', () => {
  it('renders one heading, direction, levels, close time, and disclaimer', () => {
    const { container } = render(<SignalTicket signal={signal} />)
    const headings = screen.getAllByRole('heading', { level: 2 })
    expect(headings).toHaveLength(1)
    expect(headings[0]).toHaveTextContent('XAU/USD Long signal')

    const ticket = container.querySelector('section')
    expect(ticket).not.toBeNull()
    if (!ticket) return

    expect(ticket).toHaveTextContent('Long')
    expect(within(ticket).getByText('LONG')).toHaveAttribute('aria-hidden', 'true')
    expect(within(ticket).getByText('Breakout at 2,341.20')).toBeInTheDocument()
    for (const label of ['Entry', 'Stop', 'Target']) {
      expect(within(ticket).getByText(label)).toBeInTheDocument()
    }
    expect(within(ticket).getByText('2,370.00')).toBeInTheDocument()
    expect(within(ticket).getByText('2R')).toBeInTheDocument()
    expect(within(ticket).getByText('Bar closed 29 Dec 2026, 14:00 UTC')).toBeInTheDocument()
    expect(
      within(ticket).getByText('Signal only. Check your broker before you trade.'),
    ).toBeInTheDocument()
  })
})

describe('DispatchPanel', () => {
  it('renders the empty sheet with the next check time and no signal or price', () => {
    render(
      <DispatchPanel
        signal={null}
        deliveries={[]}
        nextCheckAt={new Date('2026-12-29T14:16:00Z')}
      />,
    )

    expect(screen.getByRole('heading', { name: 'No signal yet.' })).toBeInTheDocument()
    expect(screen.getByText(/14:16 UTC/)).toBeInTheDocument()
    expect(screen.queryByText(/Long|Short/)).not.toBeInTheDocument()
    expect(screen.queryByText(/2,341|2,326|2,370/)).not.toBeInTheDocument()
    expect(screen.queryByText('Entry')).not.toBeInTheDocument()
  })
})

describe('StatusLine', () => {
  it('shows a failed scan as failed with no alert and the next check time', () => {
    render(
      <StatusLine
        scan={{
          id: 'scan-1',
          status: 'failed',
          finishedAt: new Date('2026-12-29T14:01:00Z'),
          barOpenTime: null,
          signalId: null,
        }}
        now={new Date('2026-12-29T14:02:00Z')}
      />,
    )

    expect(screen.getByText(/check failed, so it sent no alert/)).toBeInTheDocument()
    expect(screen.getByText(/14:16 UTC/)).toBeInTheDocument()
  })

  it('shows the last check time and success for a succeeded scan', () => {
    render(
      <StatusLine
        scan={{
          id: 'scan-2',
          status: 'succeeded',
          finishedAt: new Date('2026-12-29T14:01:00Z'),
          barOpenTime: new Date('2026-12-29T13:00:00Z'),
          signalId: signal.id,
        }}
        now={new Date('2026-12-29T14:02:00Z')}
      />,
    )

    expect(screen.getByText(/Succeeded\./)).toBeInTheDocument()
    expect(screen.getByText(/14:01 UTC/)).toBeInTheDocument()
    expect(screen.getByText(/14:16 UTC/)).toBeInTheDocument()
  })
})

describe('DeliveryStatusList', () => {
  const cases: Array<[DeliveryState, string]> = [
    ['not_set_up', 'Not Set Up'],
    ['off', 'Off'],
    ['not_sent', 'Not Sent'],
    ['pending', 'Waiting'],
    ['sending', 'Sending'],
    ['sent', 'Sent'],
    ['delivered', 'Delivered'],
    ['failed', 'Failed'],
  ]

  it.each(cases)('renders %s as a word plus a decorative mark', (state, label) => {
    const { container } = render(
      <DeliveryStatusList
        deliveries={[
          { channel: 'telegram', state },
          { channel: 'sms', state },
        ]}
      />,
    )

    expect(screen.getAllByText(label)).toHaveLength(2)
    const marks = container.querySelectorAll('li [aria-hidden="true"]')
    expect(marks).toHaveLength(2)
    for (const mark of marks) {
      const item = mark.closest('li')
      expect(item).not.toBeNull()
      expect(item?.textContent).toContain(label)
      expect(mark.textContent?.trim().length).toBeGreaterThan(0)
    }
  })
})

describe('SignalTable', () => {
  it('shows the empty sentence instead of a table when there are no signals', () => {
    render(<SignalTable signals={[]} deliveriesBySignal={{}} caption="Recent signals" />)

    expect(screen.getByText('Signals will collect here, newest first.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('renders an accessible table with delivery words for a signal', () => {
    const views: Record<string, DeliveryView[]> = {
      [signal.id]: [
        { channel: 'telegram', state: 'sent' },
        { channel: 'sms', state: 'off' },
      ],
    }
    render(
      <SignalTable signals={[signal]} deliveriesBySignal={views} caption="Recent signals" />,
    )

    const table = screen.getByRole('table', { name: 'Recent signals' })
    const region = screen.getByRole('region', { name: 'Recent signals' })
    expect(region).toContainElement(table)
    expect(region).toHaveAttribute('tabindex', '0')
    expect(within(table).getByRole('columnheader', { name: 'Bar closed' })).toBeInTheDocument()
    expect(within(table).getByRole('columnheader', { name: 'SMS' })).toBeInTheDocument()
    expect(within(table).getByText('29 Dec 2026, 14:00 UTC')).toBeInTheDocument()
    expect(within(table).getByText('Long')).toBeInTheDocument()
    expect(within(table).getByText('2,341.20')).toBeInTheDocument()
    expect(within(table).getByText('Sent')).toBeInTheDocument()
    expect(within(table).getByText('Off')).toBeInTheDocument()
  })
})
