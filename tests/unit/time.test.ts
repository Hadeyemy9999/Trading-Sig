import { describe, expect, it } from 'vitest'
import { isScanDue, nextScanAt } from '@/lib/time'

describe('isScanDue', () => {
  it.each([
    '2026-12-29T14:00:00Z',
    '2026-12-29T14:01:00Z',
    '2026-12-29T14:16:00Z',
    '2026-12-29T14:17:00Z',
  ])('is true at %s because the 1-minute strategy scans every minute', (iso) => {
    expect(isScanDue(new Date(iso))).toBe(true)
  })
})

describe('nextScanAt', () => {
  it('finds the upcoming tick at five seconds past the minute', () => {
    expect(nextScanAt(new Date('2026-12-29T14:07:00Z')).toISOString()).toBe(
      '2026-12-29T14:07:05.000Z',
    )
    expect(nextScanAt(new Date('2026-12-29T14:07:30Z')).toISOString()).toBe(
      '2026-12-29T14:08:05.000Z',
    )
  })

  it('moves forward when now is exactly the tick time', () => {
    expect(nextScanAt(new Date('2026-12-29T14:16:05Z')).toISOString()).toBe(
      '2026-12-29T14:17:05.000Z',
    )
  })

  it('wraps over midnight and month end', () => {
    expect(nextScanAt(new Date('2026-12-31T23:59:00Z')).toISOString()).toBe(
      '2026-12-31T23:59:05.000Z',
    )
    expect(nextScanAt(new Date('2026-12-31T23:59:30Z')).toISOString()).toBe(
      '2027-01-01T00:00:05.000Z',
    )
  })
})
