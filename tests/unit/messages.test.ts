import { describe, expect, it } from 'vitest'
import { renderSmsMessage, renderTelegramMessage, smsCodeMessage } from '@/features/alerts/messages'

const signal = {
  instrument: 'EUR/USD',
  timeframe: '1m' as const,
  barOpenTime: new Date('2026-12-29T13:59:00Z'),
  direction: 'long' as const,
  entryPrice: '1.08542',
  durationMinutes: 15,
}

describe('renderTelegramMessage', () => {
  it('renders the exact BUY template using the 1-minute bar close time', () => {
    expect(renderTelegramMessage(signal)).toBe(
      [
        'Bellwether signal',
        'EUR/USD, 1-minute bars',
        'BUY at 1.08542',
        'Trade duration: 15 minutes',
        'Bar closed: 29 Dec 2026, 14:00 UTC',
        '',
        'Signal only. Check your broker before you trade.',
      ].join('\n'),
    )
  })

  it('uses SELL for a short signal and omits duration when the strategy has none', () => {
    const short = { ...signal, direction: 'short' as const, durationMinutes: null }
    const message = renderTelegramMessage(short)
    expect(message).toContain('SELL at 1.08542')
    expect(message).not.toContain('Trade duration')
  })
})

describe('renderSmsMessage', () => {
  it('renders one plain-text segment under 320 characters', () => {
    const message = renderSmsMessage(signal)
    expect(message).toBe(
      'Bellwether BUY EUR/USD 1m at 1.08542. Duration 15 minutes. Bar closed 14:00 UTC. Signal only. Check your broker before you trade.',
    )
    expect(message.length).toBeLessThan(320)
  })
})

describe('smsCodeMessage', () => {
  it('renders the verification text', () => {
    expect(smsCodeMessage('012345')).toBe('Bellwether code: 012345. It expires in 10 minutes.')
  })
})
