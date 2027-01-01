import Decimal from 'decimal.js'

const priceFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const quoteFormatters = new Map<number, Intl.NumberFormat>()

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export function formatPrice(value: Decimal.Value): string {
  return priceFormatter.format(new Decimal(value).toNumber())
}

function quoteDecimals(number: number): number {
  const abs = Math.abs(number)
  if (abs !== 0 && abs < 10) return 5
  if (abs < 1000) return 3
  return 2
}

/** Formats a quote with enough decimals for forex pairs, JPY pairs, metals and crypto. */
export function formatQuote(value: Decimal.Value): string {
  const number = new Decimal(value).toNumber()
  const decimals = quoteDecimals(number)
  const formatter = quoteFormatters.get(decimals) ?? new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
  quoteFormatters.set(decimals, formatter)
  return formatter.format(number)
}

export function formatDirection(direction: 'long' | 'short'): 'Long' | 'Short' {
  return direction === 'long' ? 'Long' : 'Short'
}

export function formatTradeDirection(direction: 'long' | 'short'): 'BUY' | 'SELL' {
  return direction === 'long' ? 'BUY' : 'SELL'
}

export function formatUtc(date: Date, style: 'time' | 'datetime' = 'datetime'): string {
  const formatter = style === 'time' ? timeFormatter : dateTimeFormatter
  return `${formatter.format(date)} UTC`
}
