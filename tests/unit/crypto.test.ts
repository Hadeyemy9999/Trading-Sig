import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { decryptPii, encryptPii, generateToken, hashOtp, hashToken, parsePiiKey, safeEqualHex } from '@/lib/crypto'

const key = randomBytes(32)

describe('PII encryption', () => {
  it('round-trips a phone number and uses a fresh IV each time', () => {
    const first = encryptPii('+14155550123', key)
    const second = encryptPii('+14155550123', key)
    expect(first).not.toBe(second)
    expect(decryptPii(first, key)).toBe('+14155550123')
    expect(decryptPii(second, key)).toBe('+14155550123')
  })

  it('rejects tampering and the wrong key', () => {
    const encrypted = encryptPii('+14155550123', key)
    const parts = encrypted.split('.')
    const tag = parts[2]
    if (!tag) throw new Error('missing tag')
    parts[2] = (tag[0] === 'A' ? 'B' : 'A') + tag.slice(1)
    expect(() => decryptPii(parts.join('.'), key)).toThrow()
    expect(() => decryptPii(encrypted, randomBytes(32))).toThrow()
  })

  it('requires a 32-byte base64 key', () => {
    expect(parsePiiKey(key.toString('base64'))).toHaveLength(32)
    expect(() => parsePiiKey('short')).toThrow('PII_ENCRYPTION_KEY must be 32 bytes in base64')
  })
})

describe('tokens and OTP hashes', () => {
  it('creates URL-safe random tokens and stable hashes', () => {
    const token = generateToken()
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(hashToken(token)).toBe(hashToken(token))
    expect(hashToken(token)).toHaveLength(64)
  })

  it('binds an OTP hash to the user', () => {
    process.env.PII_ENCRYPTION_KEY = key.toString('base64')
    expect(hashOtp('user-a', '123456')).toBe(hashOtp('user-a', '123456'))
    expect(hashOtp('user-a', '123456')).not.toBe(hashOtp('user-b', '123456'))
    expect(safeEqualHex(hashOtp('user-a', '123456'), hashOtp('user-a', '654321'))).toBe(false)
    expect(safeEqualHex('aa', 'aaa')).toBe(false)
  })
})
