import type { Signal } from './types'

export const SIGNAL_PAGE_SIZE = 20

export function parseCursor(raw: string | string[] | undefined): number | null {
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) return null
  const value = Number(raw)
  return Number.isSafeInteger(value) ? value : null
}

export function toSignalPage<T extends Pick<Signal, 'seq'>>(
  rows: T[],
  pageSize: number = SIGNAL_PAGE_SIZE,
): { items: T[]; nextCursor: number | null } {
  const items = rows.slice(0, pageSize)
  const nextCursor = rows.length > pageSize ? (items.at(-1)?.seq ?? null) : null
  return { items, nextCursor }
}
