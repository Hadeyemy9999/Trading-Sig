import { describe, expect, it } from 'vitest'
import { buildCsp, getWebEnv, getWorkerEnv } from '@/lib/env'

const PII_KEY = Buffer.alloc(32, 7).toString('base64')
const BOT_TOKEN = '123456789:abcdefghijklmnopqrstuvwxyz'

function webEnv(overrides: Partial<NodeJS.ProcessEnv> = {}): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'test',
    APP_URL: 'http://localhost:3000',
    SUPABASE_URL: 'http://127.0.0.1:54321',
    SUPABASE_ANON_KEY: 'anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
    PII_ENCRYPTION_KEY: PII_KEY,
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    TELEGRAM_BOT_USERNAME: 'BellwetherBot',
    TELEGRAM_WEBHOOK_SECRET: 's'.repeat(32),
    ...overrides,
  }
}

function workerEnv(overrides: Partial<NodeJS.ProcessEnv> = {}): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'test',
    APP_URL: 'http://localhost:3000',
    SUPABASE_URL: 'http://127.0.0.1:54321',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
    PII_ENCRYPTION_KEY: PII_KEY,
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    ...overrides,
  }
}

describe('getWebEnv', () => {
  it('parses a complete web env and returns a 32-byte key', () => {
    const env = getWebEnv(webEnv())
    expect(env.appUrl).toBe('http://localhost:3000')
    expect(env.piiEncryptionKey).toHaveLength(32)
    expect(Buffer.isBuffer(env.piiEncryptionKey)).toBe(true)
    expect(env.twilio).toBeNull()
  })

  it('rejects a trailing slash on APP_URL', () => {
    expect(() => getWebEnv(webEnv({ APP_URL: 'http://localhost:3000/' }))).toThrow(/slash/i)
  })

  it('rejects a non-HTTPS APP_URL in production', () => {
    expect(() => getWebEnv(webEnv({ NODE_ENV: 'production', APP_URL: 'http://example.com' }))).toThrow(/https/i)
    expect(() => getWebEnv(webEnv({ NODE_ENV: 'production', APP_URL: 'https://example.com' }))).not.toThrow()
  })

  it('returns Twilio config only when all three variables are set', () => {
    const env = getWebEnv(
      webEnv({
        TWILIO_ACCOUNT_SID: 'AC123',
        TWILIO_AUTH_TOKEN: 'auth-token',
        TWILIO_MESSAGING_SERVICE_SID: 'MG123',
      }),
    )
    expect(env.twilio).toEqual({
      accountSid: 'AC123',
      authToken: 'auth-token',
      messagingServiceSid: 'MG123',
    })
  })

  it.each([
    ['one variable', { TWILIO_ACCOUNT_SID: 'AC123' }],
    ['two variables', { TWILIO_ACCOUNT_SID: 'AC123', TWILIO_AUTH_TOKEN: 'auth-token' }],
  ])('rejects a partial Twilio group (%s)', (_label, overrides) => {
    expect(() => getWebEnv(webEnv(overrides))).toThrow(/Twilio/)
  })

  it('rejects missing or invalid private web settings', () => {
    expect(() => getWebEnv(webEnv({ PII_ENCRYPTION_KEY: undefined }))).toThrow()
    expect(() => getWebEnv(webEnv({ PII_ENCRYPTION_KEY: 'short' }))).toThrow()
    expect(() => getWebEnv(webEnv({ TELEGRAM_BOT_TOKEN: undefined }))).toThrow()
    expect(() => getWebEnv(webEnv({ TELEGRAM_BOT_TOKEN: 'short' }))).toThrow()
    expect(() => getWebEnv(webEnv({ TELEGRAM_BOT_USERNAME: undefined }))).toThrow()
    expect(() => getWebEnv(webEnv({ TELEGRAM_BOT_USERNAME: '@bad name' }))).toThrow()
    expect(() => getWebEnv(webEnv({ TELEGRAM_WEBHOOK_SECRET: 'short' }))).toThrow()
  })
})

describe('getWorkerEnv', () => {
  it('requires only the worker settings and keeps Twilio optional', () => {
    const env = getWorkerEnv(workerEnv())
    expect(env.appUrl).toBe('http://localhost:3000')
    expect(env.telegramBotToken).toBe(BOT_TOKEN)
    expect(env.twilio).toBeNull()
  })

  it('requires TELEGRAM_BOT_TOKEN', () => {
    expect(() => getWorkerEnv(workerEnv({ TELEGRAM_BOT_TOKEN: undefined }))).toThrow()
  })

  it('rejects a non-HTTPS APP_URL in production', () => {
    expect(() => getWorkerEnv(workerEnv({ NODE_ENV: 'production', APP_URL: 'http://example.com' }))).toThrow(/https/i)
  })

  it('returns Twilio config when all three variables are set', () => {
    const env = getWorkerEnv(
      workerEnv({
        TWILIO_ACCOUNT_SID: 'AC123',
        TWILIO_AUTH_TOKEN: 'auth-token',
        TWILIO_MESSAGING_SERVICE_SID: 'MG123',
      }),
    )
    expect(env.twilio?.accountSid).toBe('AC123')
  })
})

describe('buildCsp', () => {
  it('uses a nonce in production and allows no unsafe source', () => {
    const csp = buildCsp('nonce-123', false)
    expect(csp).toContain("script-src 'self' 'nonce-nonce-123' 'strict-dynamic'")
    expect(csp).not.toContain('unsafe-eval')
    expect(csp).not.toContain('unsafe-inline')
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("connect-src 'self' wss://api.derivws.com")
  })

  it('allows eval only in development', () => {
    expect(buildCsp('n', true)).toContain("'unsafe-eval'")
  })
})
