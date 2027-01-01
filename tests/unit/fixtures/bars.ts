import type { Bar } from '@/features/signals/types'

export type BarRow = { high: string; low: string; close: string }

export const FLAT_ROW: BarRow = { high: '101', low: '99', close: '100' }

export function barsFromRows(rows: BarRow[], lastOpen = new Date('2026-12-29T14:00:00Z')): Bar[] {
  const start = lastOpen.getTime() - (rows.length - 1) * 3_600_000
  return rows.map((row, index) => ({
    openTime: new Date(start + index * 3_600_000),
    open: row.close,
    high: row.high,
    low: row.low,
    close: row.close,
  }))
}

export function minuteBarsFromRows(
  rows: BarRow[],
  lastOpen = new Date('2026-12-29T14:00:00Z'),
): Bar[] {
  const start = lastOpen.getTime() - (rows.length - 1) * 60_000
  return rows.map((row, index) => ({
    openTime: new Date(start + index * 60_000),
    open: row.close,
    high: row.high,
    low: row.low,
    close: row.close,
  }))
}

export function flatRows(count: number, row: BarRow = FLAT_ROW): BarRow[] {
  return Array.from({ length: count }, () => row)
}

export function flatBars(count: number, row: BarRow = FLAT_ROW): Bar[] {
  return barsFromRows(flatRows(count, row))
}
