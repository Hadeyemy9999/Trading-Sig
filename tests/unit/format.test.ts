import { describe, expect, it } from 'vitest'
import { formatDirection, formatPrice, formatQuote, formatUtc } from '@/lib/format'

describe('formatPrice', () => {
  it('groups thousands and always shows two decimals', () => {
    expect(formatPrice('2341.2')).toBe('2,341.20')
    expect(formatPrice('98.892857')).toBe('98.89')
    expect(formatPrice(0)).toBe('0.00')
  })
})

describe('formatQuote', () => {
  it('shows 5 decimals for forex, 3 for JPY pairs and 2 for metals and crypto', () => {
    expect(formatQuote('1.08542')).toBe('1.08542')
    expect(formatQuote('151.42')).toBe('151.420')
    expect(formatQuote('2341.2')).toBe('2,341.20')
    expect(formatQuote('64510')).toBe('64,510.00')
  })
})

describe('formatDirection', () => {
  it('uses title case words', () => {
    expect(formatDirection('long')).toBe('Long')
    expect(formatDirection('short')).toBe('Short')
  })
})

describe('formatUtc', () => {
  const date = new Date('2026-12-29T14:00:00.000Z')

  it('formats a UTC clock time', () => {
    expect(formatUtc(date, 'time')).toBe('14:00 UTC')
  })

  it('formats a UTC date and time', () => {
    expect(formatUtc(date, 'datetime')).toBe('29 Dec 2026, 14:00 UTC')
  })
})
