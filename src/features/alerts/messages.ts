import { timeframeLabel, timeframeMs, type Timeframe } from '@/features/market/timeframes'
import type { SignalDirection } from '@/features/signals/types'
import { formatQuote, formatTradeDirection, formatUtc } from '@/lib/format'

export type AlertMessageSignal = {
  instrument: string
  timeframe: Timeframe
  barOpenTime: Date
  direction: SignalDirection
  entryPrice: string
  durationMinutes: number | null
}

export const TELEGRAM_LINKED_REPLY = 'Connected. Bellwether alerts will arrive in this chat.'
export const TELEGRAM_EXPIRED_REPLY = 'This link has expired. Open Bellwether and select Connect Telegram again.'
export const TELEGRAM_CHAT_IN_USE_REPLY =
  'This Telegram account is connected to another Bellwether account. Disconnect it there first.'

function barClosedAt(signal: AlertMessageSignal): Date {
  return new Date(signal.barOpenTime.getTime() + timeframeMs(signal.timeframe))
}

export function renderTelegramMessage(signal: AlertMessageSignal): string {
  const direction = formatTradeDirection(signal.direction)
  const closed = formatUtc(barClosedAt(signal), 'datetime')
  const lines = [
    'Bellwether signal',
    `${signal.instrument}, ${timeframeLabel(signal.timeframe)} bars`,
    `${direction} at ${formatQuote(signal.entryPrice)}`,
  ]
  if (signal.durationMinutes !== null) {
    lines.push(`Trade duration: ${signal.durationMinutes} minutes`)
  }
  lines.push(`Bar closed: ${closed}`, '', 'Signal only. Check your broker before you trade.')
  return lines.join('\n')
}

export function renderSmsMessage(signal: AlertMessageSignal): string {
  const direction = formatTradeDirection(signal.direction)
  const closed = formatUtc(barClosedAt(signal), 'time')
  const duration =
    signal.durationMinutes !== null ? ` Duration ${signal.durationMinutes} minutes.` : ''

  return `Bellwether ${direction} ${signal.instrument} ${signal.timeframe} at ${formatQuote(signal.entryPrice)}.${duration} Bar closed ${closed}. Signal only. Check your broker before you trade.`
}

export function smsCodeMessage(code: string): string {
  return `Bellwether code: ${code}. It expires in 10 minutes.`
}
