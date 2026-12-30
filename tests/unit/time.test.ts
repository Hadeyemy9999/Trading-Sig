import { describe, expect, it } from 'vitest'
import { isScanDue, nextScanAt } from '@/lib/time'

describe('isScanDue', () => {
  it.each(['2026-12-29T14:01:00Z', '2026-12-29T14:16:00Z', '2026-12-29T14:31:00Z', '2026-12-29T14:46:00Z'])(
    'is true at %s',
    (iso) => expect(isScanDue(new Date(iso))).toBe(true),
  )

  it.each(['2026-12-29T14:00:00Z', '2026-12-29T14:15:00Z', '2026-12-29T14:17:00Z'])('is false at %s', (iso) => {
    expect(isScanDue(new Date(iso))).toBe(false)
  })
})

describe('nextScanAt', () => {
  it('finds the next quarter-hour check', () => {
    expect(nextScanAt(new Date('2026-12-29T14:07:00Z')).toISOString()).toBe('2026-12-29T14:16:00.000Z')
  })

  it('moves forward when now is exactly a scan minute', () => {
    expect(nextScanAt(new Date('2026-12-29T14:16:00Z')).toISOString()).toBe('2026-12-29T14:31:00.000Z')
  })

  it('wraps over midnight and month end', () => {
    expect(nextScanAt(new Date('2026-12-31T23:59:00Z')).toISOString()).toBe('2027-01-01T00:01:00.000Z')
  })
})
