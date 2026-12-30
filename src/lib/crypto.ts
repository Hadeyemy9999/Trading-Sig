import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto'

const PII_KEY_ERROR = 'PII_ENCRYPTION_KEY must be 32 bytes in base64'

function assertKey(key: Buffer): void {
  if (!Buffer.isBuffer(key) || key.length !== 32) {
    throw new Error('PII encryption key must be 32 bytes')
  }
}

export function generateToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

export function parsePiiKey(base64: string): Buffer {
  if (typeof base64 !== 'string') throw new Error(PII_KEY_ERROR)
  const trimmed = base64.trim()
  const key = Buffer.from(trimmed, 'base64')
  if (key.length !== 32 || key.toString('base64') !== trimmed) {
    throw new Error(PII_KEY_ERROR)
  }
  return key
}

export function hashOtp(userId: string, code: string): string {
  const key = parsePiiKey(process.env.PII_ENCRYPTION_KEY ?? '')
  return createHmac('sha256', key).update(`${userId}:${code}`, 'utf8').digest('hex')
}

export function encryptPii(plaintext: string, key: Buffer): string {
  if (!plaintext) throw new Error('PII plaintext must not be empty')
  assertKey(key)

  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()

  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${ciphertext.toString('base64url')}`
}

export function decryptPii(payload: string, key: Buffer): string {
  assertKey(key)

  const parts = payload.split('.')
  const [version, ivPart, tagPart, ciphertextPart] = parts
  if (parts.length !== 4 || version !== 'v1' || !ivPart || !tagPart || ciphertextPart === undefined) {
    throw new Error('Invalid encrypted payload')
  }

  const iv = Buffer.from(ivPart, 'base64url')
  const tag = Buffer.from(tagPart, 'base64url')
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error('Invalid encrypted payload')
  }

  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextPart, 'base64url')),
    decipher.final(),
  ]).toString('utf8')
}

export function safeEqualHex(a: string, b: string): boolean {
  if (a.length === 0 || a.length !== b.length) return false
  if (!/^[0-9a-fA-F]+$/.test(a) || !/^[0-9a-fA-F]+$/.test(b)) return false
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'))
}
