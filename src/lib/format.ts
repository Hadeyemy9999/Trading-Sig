import Decimal from 'decimal.js'

const priceFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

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

export function formatDirection(direction: 'long' | 'short'): 'Long' | 'Short' {
  return direction === 'long' ? 'Long' : 'Short'
}

export function formatUtc(date: Date, style: 'time' | 'datetime' = 'datetime'): string {
  const formatter = style === 'time' ? timeFormatter : dateTimeFormatter
  return `${formatter.format(date)} UTC`
}
