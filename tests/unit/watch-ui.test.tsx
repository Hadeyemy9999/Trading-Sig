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
  instrument: 'EUR/USD',
  timeframe: '1m',
  strategyVersion: 'binary-1m-ema15-ema50-cross-v1',
  barOpenTime: new Date('2026-12-29T13:59:00Z'),
  direction: 'long',
  entryPrice: '1.08542',
  stopPrice: '1.08542',
  targetPrice: '1.08542',
  atr: '0',
  createdAt: new Date('2026-12-29T14:00:05Z'),
}

describe('SignalTicket', () => {
  it('renders one heading, BUY direction, entry, duration, close time, and disclaimer', () => {
    const { container } = render(<SignalTicket signal={signal} />)
    const headings = screen.getAllByRole('heading', { level: 2 })
    expect(headings).toHaveLength(1)
    expect(headings[0]).toHaveTextContent('EUR/USD BUY signal')

    const ticket = container.querySelector('section')
    expect(ticket).not.toBeNull()
    if (!ticket) return

    expect(within(ticket).getByText('BUY')).toHaveAttribute('aria-hidden', 'true')
    expect(
      within(ticket).getByText('EMA 15 × EMA 50 crossover at 1.08542'),
    ).toBeInTheDocument()
    for (const label of ['Entry', 'Trade duration', 'Entry window']) {
      expect(within(ticket).getByText(label)).toBeInTheDocument()
    }
    expect(within(ticket).getAllByText('1.08542').length).toBeGreaterThan(0)
    expect(within(ticket).getByText('15 min')).toBeInTheDocument()
    expect(within(ticket).getByText('5 min')).toBeInTheDocument()
    expect(within(ticket).getByText('1M bars · 1-minute')).toBeInTheDocument()
    expect(within(ticket).getByText('Bar closed 29 Dec 2026, 14:00 UTC')).toBeInTheDocument()
    expect(
      within(ticket).getByText('Signal only. Check your broker before you trade.'),
    ).toBeInTheDocument()
  })

  it('reads the strategy text and timeframe from the old Donchian version', () => {
    const oldSignal: Signal = {
      ...signal,
      id: 'signal-old',
      instrument: 'XAU/USD',
      timeframe: '1h',
      strategyVersion: 'xauusd-1h-donchian-20-ema50-atr14-v1',
      entryPrice: '2341.5',
      barOpenTime: new Date('2026-12-29T13:00:00Z'),
    }
    const { container } = render(<SignalTicket signal={oldSignal} />)
    const ticket = container.querySelector('section')
    expect(ticket).not.toBeNull()
    if (!ticket) return

    expect(
      within(ticket).getByText('Donchian 20 breakout × EMA 50 at 2,341.50'),
    ).toBeInTheDocument()
    expect(within(ticket).getByText('1H bars · 1-hour')).toBeInTheDocument()
    expect(within(ticket).getByText('Bar closed 29 Dec 2026, 14:00 UTC')).toBeInTheDocument()
    expect(within(ticket).queryByText(/EMA 15/)).not.toBeInTheDocument()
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
    expect(screen.getByText(/14:02 UTC/)).toBeInTheDocument()
  })

  it('shows the last check time and success for a succeeded scan', () => {
    render(
      <StatusLine
        scan={{
          id: 'scan-2',
          status: 'succeeded',
          finishedAt: new Date('2026-12-29T14:01:00Z'),
          barOpenTime: new Date('2026-12-29T14:00:00Z'),
          signalId: signal.id,
        }}
        now={new Date('2026-12-29T14:02:00Z')}
      />,
    )

    expect(screen.getByText(/Succeeded\./)).toBeInTheDocument()
    expect(screen.getByText(/14:01 UTC/)).toBeInTheDocument()
    expect(screen.getByText(/14:02 UTC/)).toBeInTheDocument()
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

  it('renders an accessible table with pair, duration and delivery words for a signal', () => {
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
    expect(within(table).getByRole('columnheader', { name: 'Pair' })).toBeInTheDocument()
    expect(within(table).getByRole('columnheader', { name: 'Duration' })).toBeInTheDocument()
    expect(within(table).getByRole('columnheader', { name: 'SMS' })).toBeInTheDocument()
    expect(within(table).getByText('EUR/USD')).toBeInTheDocument()
    expect(within(table).getByText('EMA 15 × EMA 50 crossover')).toBeInTheDocument()
    expect(within(table).getByText('1M')).toBeInTheDocument()
    expect(within(table).getByText('29 Dec 2026, 14:00 UTC')).toBeInTheDocument()
    expect(within(table).getByText('BUY')).toBeInTheDocument()
    expect(within(table).getByText('1.08542')).toBeInTheDocument()
    expect(within(table).getByText('15 min')).toBeInTheDocument()
    expect(within(table).getByText('Sent')).toBeInTheDocument()
    expect(within(table).getByText('Off')).toBeInTheDocument()
  })

  it('shows the old Donchian strategy text and 1H timeframe for a stored XAU/USD signal', () => {
    const oldSignal: Signal = {
      ...signal,
      id: 'signal-old',
      instrument: 'XAU/USD',
      timeframe: '1h',
      strategyVersion: 'xauusd-1h-donchian-20-ema50-atr14-v1',
      barOpenTime: new Date('2026-12-29T13:00:00Z'),
    }
    render(
      <SignalTable signals={[oldSignal]} deliveriesBySignal={{}} caption="Signal history" />,
    )

    const table = screen.getByRole('table', { name: 'Signal history' })
    expect(within(table).getByText('Donchian 20 breakout × EMA 50')).toBeInTheDocument()
    expect(within(table).getByText('1H')).toBeInTheDocument()
    expect(within(table).queryByText(/EMA 15/)).not.toBeInTheDocument()
    expect(within(table).queryByText(/EMA 50 crossover/)).not.toBeInTheDocument()
  })
})
