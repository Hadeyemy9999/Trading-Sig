import type { SignalDirection } from '@/features/signals/types'
import { formatPrice, formatUtc } from '@/lib/format'

export type AlertMessageSignal = {
  instrument: string
  timeframe: '1h'
  barOpenTime: Date
  direction: SignalDirection
  entryPrice: string
  stopPrice: string
  targetPrice: string
}

export const TELEGRAM_LINKED_REPLY = 'Connected. Bellwether alerts will arrive in this chat.'
export const TELEGRAM_EXPIRED_REPLY = 'This link has expired. Open Bellwether and select Connect Telegram again.'
export const TELEGRAM_CHAT_IN_USE_REPLY =
  'This Telegram account is connected to another Bellwether account. Disconnect it there first.'

function barClosedAt(signal: AlertMessageSignal): Date {
  return new Date(signal.barOpenTime.getTime() + 3_600_000)
}

export function renderTelegramMessage(signal: AlertMessageSignal): string {
  const direction = signal.direction.toUpperCase()
  const closed = formatUtc(barClosedAt(signal), 'datetime')

  return [
    'Bellwether signal',
    `${signal.instrument}, 1-hour bars`,
    `${direction} breakout at ${formatPrice(signal.entryPrice)}`,
    `Stop: ${formatPrice(signal.stopPrice)}`,
    `Target: ${formatPrice(signal.targetPrice)}`,
    'Reward/risk: 2 to 1',
    `Bar closed: ${closed}`,
    '',
    'Signal only. Check your broker before you trade.',
  ].join('\n')
}

export function renderSmsMessage(signal: AlertMessageSignal): string {
  const direction = signal.direction.toUpperCase()
  const closed = formatUtc(barClosedAt(signal), 'time')

  return `Bellwether ${direction} ${signal.instrument} 1h at ${formatPrice(signal.entryPrice)}. Stop ${formatPrice(signal.stopPrice)}. Target ${formatPrice(signal.targetPrice)}. Reward/risk 2 to 1. Bar closed ${closed}. Signal only. Check your broker before you trade.`
}

export function smsCodeMessage(code: string): string {
  return `Bellwether code: ${code}. It expires in 10 minutes.`
}
