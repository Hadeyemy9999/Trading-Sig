import { describe, expect, it } from 'vitest'
import { renderSmsMessage, renderTelegramMessage, smsCodeMessage } from '@/features/alerts/messages'

const signal = {
  instrument: 'XAU/USD',
  timeframe: '1h' as const,
  barOpenTime: new Date('2026-12-29T13:00:00Z'),
  direction: 'long' as const,
  entryPrice: '2341.2',
  stopPrice: '2326.8',
  targetPrice: '2370',
}

describe('renderTelegramMessage', () => {
  it('renders the exact long template using the bar close time', () => {
    expect(renderTelegramMessage(signal)).toBe(
      [
        'Bellwether signal',
        'XAU/USD, 1-hour bars',
        'LONG breakout at 2,341.20',
        'Stop: 2,326.80',
        'Target: 2,370.00',
        'Reward/risk: 2 to 1',
        'Bar closed: 29 Dec 2026, 14:00 UTC',
        '',
        'Signal only. Check your broker before you trade.',
      ].join('\n'),
    )
  })

  it('uses SHORT for a short signal', () => {
    expect(renderTelegramMessage({ ...signal, direction: 'short' })).toContain('SHORT breakout at 2,341.20')
  })
})

describe('renderSmsMessage', () => {
  it('renders one plain-text segment under 320 characters', () => {
    const message = renderSmsMessage(signal)
    expect(message).toBe(
      'Bellwether LONG XAU/USD 1h at 2,341.20. Stop 2,326.80. Target 2,370.00. Reward/risk 2 to 1. Bar closed 14:00 UTC. Signal only. Check your broker before you trade.',
    )
    expect(message.length).toBeLessThan(320)
  })
})

describe('smsCodeMessage', () => {
  it('renders the verification text', () => {
    expect(smsCodeMessage('012345')).toBe('Bellwether code: 012345. It expires in 10 minutes.')
  })
})
