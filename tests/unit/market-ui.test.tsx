import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { SignalBox } from '@/components/signal-box'
import { StrategyBox } from '@/components/strategy-box'
import { TradeJournal } from '@/components/trade-journal'
import type { TrackerSignal } from '@/features/signals/tracker'

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

const barOpenTime = Date.parse('2026-12-29T13:59:00Z')
const barClose = barOpenTime + 60_000

const signal: TrackerSignal = {
  id: 's1',
  instrument: 'EUR/USD',
  direction: 'long',
  entryPrice: '1.08542',
  strategyLabel: 'EMA 15 × EMA 50 crossover',
  timeframe: '1m',
  barOpenTime,
  durationMinutes: 15,
  entryWindowMinutes: 5,
}

describe('StrategyBox', () => {
  it('shows the active crossover rules, timeframe, duration and pair count', () => {
    render(<StrategyBox />)

    expect(
      screen.getByRole('heading', { name: 'EMA 15 × EMA 50 Crossover' }),
    ).toBeInTheDocument()
    expect(screen.getByText('binary-1m-ema15-ema50-cross-v1')).toBeInTheDocument()
    expect(screen.getByText('1M (primary)')).toBeInTheDocument()
    expect(screen.getAllByText(/15 minutes/).length).toBeGreaterThan(0)
    expect(screen.getByText(/EMA 50 \(close\), blue/)).toBeInTheDocument()
    expect(screen.getByText(/EMA 15 \(close\), yellow/)).toBeInTheDocument()
    expect(screen.getByText('14')).toBeInTheDocument()
    expect(screen.getByText(/watches 14 pairs on 1-minute candles/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Market Tracker' })).toHaveAttribute(
      'href',
      '/watch',
    )
  })
})

describe('SignalBox', () => {
  it('shows the empty sentence when there are no signals', () => {
    render(<SignalBox signals={[]} nowMs={barClose} />)
    expect(
      screen.getByText('No signals yet. Bellwether checks every pair after each 1M bar closes.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All Signals' })).toHaveAttribute('href', '/signals')
  })

  it('shows an active signal with pair, direction, entry, duration and window', () => {
    render(<SignalBox signals={[signal]} nowMs={barClose + 60_000} />)

    expect(screen.getByText('EUR/USD')).toBeInTheDocument()
    expect(screen.getByText('BUY')).toBeInTheDocument()
    expect(screen.getByText('Current active')).toBeInTheDocument()
    expect(screen.getByText('1.08542')).toBeInTheDocument()
    expect(screen.getByText(/15 minutes/)).toBeInTheDocument()
    expect(screen.getByText(/4m entry window left/)).toBeInTheDocument()
    expect(screen.getByText('Bar closed 29 Dec 2026, 14:00 UTC')).toBeInTheDocument()
  })

  it('shows a finished signal after the trade window', () => {
    render(<SignalBox signals={[signal]} nowMs={barClose + 15 * 60_000} />)
    expect(screen.getByText('Finished')).toBeInTheDocument()
    expect(screen.getByText(/Finished 15m trade/)).toBeInTheDocument()
  })
})

describe('TradeJournal', () => {
  it('records a skipped signal and shows it in the journal table', () => {
    render(<TradeJournal signals={[signal]} />)

    expect(screen.getByText('Unrecorded')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Record' }))

    expect(
      screen.getByRole('heading', { name: 'Record trade result' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('No (Skipped)'))
    fireEvent.change(screen.getByLabelText('Honest trader feedback'), {
      target: { value: 'I was away from the screen.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save Journal Record' }))

    expect(screen.getByText('Skipped')).toBeInTheDocument()
    expect(screen.getByText('I was away from the screen.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
  })

  it('shows the old Donchian strategy text and timeframe in a journal row', () => {
    render(
      <TradeJournal
        signals={[
          {
            ...signal,
            id: 'old-1',
            instrument: 'XAU/USD',
            timeframe: '1h',
            strategyLabel: 'Donchian 20 breakout × EMA 50',
          },
        ]}
      />,
    )

    expect(
      screen.getByText('[1H] Donchian 20 breakout × EMA 50'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/EMA 15/)).not.toBeInTheDocument()
  })

  it('shows the empty journal sentence without signals', () => {
    render(<TradeJournal signals={[]} />)
    expect(
      screen.getByText('No signals to journal yet. Records appear here as signals print.'),
    ).toBeInTheDocument()
  })
})
