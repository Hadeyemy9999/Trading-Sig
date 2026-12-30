import { describe, expect, it } from 'vitest'
import { parseCursor, toSignalPage } from '@/features/signals/pagination'

const row = (seq: number) => ({ seq })

describe('parseCursor', () => {
  it.each([
    ['12', 12],
    ['1', 1],
    ['9007199254740991', 9007199254740991],
  ])('parses %s', (raw, expected) => {
    expect(parseCursor(raw)).toBe(expected)
  })

  it.each(['0', '-1', '01', 'abc', '1.5', '', '9007199254740992', undefined, ['1', '2']])(
    'rejects %s',
    (raw) => {
      expect(parseCursor(raw as string | string[] | undefined)).toBeNull()
    },
  )
})

describe('toSignalPage', () => {
  it('uses the extra row only to prove another page exists', () => {
    const page = toSignalPage([11, 10, 9, 8].map(row) as never, 3)
    expect(page.items.map((item) => item.seq)).toEqual([11, 10, 9])
    expect(page.nextCursor).toBe(9)
  })

  it('returns no cursor when no extra row exists', () => {
    const page = toSignalPage([11, 10, 9].map(row) as never, 3)
    expect(page.nextCursor).toBeNull()
  })
})
