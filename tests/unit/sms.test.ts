import { describe, expect, it, vi } from 'vitest'

vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>()
  return { ...actual, randomInt: vi.fn(() => 42) }
})

import { canRequestSmsCode, generateSmsCode } from '@/features/alerts/sms'
import { allowedCurrentStatuses, mapTwilioStatus } from '@/features/alerts/twilio-status'

describe('generateSmsCode', () => {
  it('left-pads a deterministic value to six digits', () => {
    expect(generateSmsCode()).toBe('000042')
  })

  it('always produces six digits', () => {
    for (let index = 0; index < 100; index += 1) {
      expect(generateSmsCode()).toMatch(/^\d{6}$/)
    }
  })
})

describe('canRequestSmsCode', () => {
  it('allows fewer than three recent codes and rejects the third and later', () => {
    expect(canRequestSmsCode(0)).toBe(true)
    expect(canRequestSmsCode(2)).toBe(true)
    expect(canRequestSmsCode(3)).toBe(false)
    expect(canRequestSmsCode(10)).toBe(false)
  })
})

describe('mapTwilioStatus', () => {
  it.each([
    ['sent', 'sent'],
    ['delivered', 'delivered'],
    ['failed', 'failed'],
    ['undelivered', 'failed'],
    ['accepted', 'ignore'],
    ['queued', 'ignore'],
    ['sending', 'ignore'],
    ['read', 'ignore'],
    ['unknown', 'ignore'],
  ] as const)('maps %s to %s', (status, expected) => {
    expect(mapTwilioStatus(status)).toBe(expected)
  })
})

describe('allowedCurrentStatuses', () => {
  it('keeps final states from moving backward', () => {
    expect(allowedCurrentStatuses('sent')).toEqual(['sent'])
    expect(allowedCurrentStatuses('delivered')).toEqual(['sent', 'delivered'])
    expect(allowedCurrentStatuses('failed')).toEqual(['sent'])
  })
})
