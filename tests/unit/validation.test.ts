import { describe, expect, it } from 'vitest'
import { e164PhoneSchema, emailSchema, smsCodeSchema, telegramUsernameSchema } from '@/lib/validation'

describe('input schemas', () => {
  it('accepts normal values', () => {
    expect(emailSchema.parse('trader@example.com')).toBe('trader@example.com')
    expect(e164PhoneSchema.parse('+14155550123')).toBe('+14155550123')
    expect(smsCodeSchema.parse('012345')).toBe('012345')
    expect(telegramUsernameSchema.parse('BellwetherBot')).toBe('BellwetherBot')
  })

  it('trims and lowercases emails', () => {
    expect(emailSchema.parse('  Trader@Example.com ')).toBe('trader@example.com')
  })

  it.each(['trader@', 'a b@example.com', ''])('rejects bad email %s', (value) => {
    expect(emailSchema.safeParse(value).success).toBe(false)
  })

  it.each(['4155550123', '+0123456789', '+1234567890123456', '+1 415 555 0123'])('rejects bad phone %s', (value) => {
    expect(e164PhoneSchema.safeParse(value).success).toBe(false)
  })

  it.each(['12345', '1234567', '12a456'])('rejects bad code %s', (value) => {
    expect(smsCodeSchema.safeParse(value).success).toBe(false)
  })
})
