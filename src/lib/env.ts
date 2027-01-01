import { z } from 'zod'
import { parsePiiKey } from '@/lib/crypto'
import { telegramUsernameSchema } from '@/lib/validation'

export type TwilioConfig = {
  accountSid: string
  authToken: string
  messagingServiceSid: string
}

export type WebEnv = {
  appUrl: string
  supabaseUrl: string
  supabaseAnonKey: string
  supabaseServiceRoleKey: string
  piiEncryptionKey: Buffer
  telegramBotToken: string
  telegramBotUsername: string
  telegramWebhookSecret: string
  twilio: TwilioConfig | null
}

export type WorkerEnv = {
  appUrl: string
  supabaseUrl: string
  supabaseServiceRoleKey: string
  piiEncryptionKey: Buffer
  telegramBotToken: string
  twilio: TwilioConfig | null
}

const supabaseUrlSchema = z.string().refine(
  (value) => {
    try {
      const url = new URL(value)
      return url.protocol === 'http:' || url.protocol === 'https:'
    } catch {
      return false
    }
  },
  { message: 'must be an absolute http(s) URL' },
)

const webSchema = z.object({
  APP_URL: z.string().min(1, 'is required'),
  SUPABASE_URL: supabaseUrlSchema,
  SUPABASE_ANON_KEY: z.string().min(1, 'is required'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1, 'is required'),
  PII_ENCRYPTION_KEY: z.string().min(1, 'is required'),
  TELEGRAM_BOT_TOKEN: z.string().min(20, 'must be at least 20 characters'),
  TELEGRAM_BOT_USERNAME: telegramUsernameSchema,
  TELEGRAM_WEBHOOK_SECRET: z.string().min(32, 'must be at least 32 characters'),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_MESSAGING_SERVICE_SID: z.string().optional(),
})

const workerSchema = z.object({
  APP_URL: z.string().min(1, 'is required'),
  SUPABASE_URL: supabaseUrlSchema,
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1, 'is required'),
  PII_ENCRYPTION_KEY: z.string().min(1, 'is required'),
  TELEGRAM_BOT_TOKEN: z.string().min(20, 'must be at least 20 characters'),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_MESSAGING_SERVICE_SID: z.string().optional(),
})

function parseWithSchema<T>(schema: z.ZodType<T>, env: NodeJS.ProcessEnv): T {
  const result = schema.safeParse(env)
  if (!result.success) {
    const issue = result.error.issues[0]
    const field = issue?.path.join('.') || 'environment'
    throw new Error(`${field}: ${issue?.message ?? 'invalid value'}`)
  }
  return result.data
}

function parseAppUrl(raw: string, nodeEnv: string | undefined): string {
  if (!raw) throw new Error('APP_URL is required')
  if (raw.endsWith('/')) throw new Error('APP_URL must not have a trailing slash')

  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('APP_URL must be an absolute URL')
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('APP_URL must use http or https')
  }
  if (nodeEnv === 'production' && url.protocol !== 'https:') {
    throw new Error('APP_URL must use https in production')
  }

  return raw
}

function parsePii(value: string): Buffer {
  try {
    return parsePiiKey(value)
  } catch {
    throw new Error('PII_ENCRYPTION_KEY must be 32 bytes in base64')
  }
}

function parseTwilio(env: NodeJS.ProcessEnv): TwilioConfig | null {
  const values = [
    env.TWILIO_ACCOUNT_SID,
    env.TWILIO_AUTH_TOKEN,
    env.TWILIO_MESSAGING_SERVICE_SID,
  ]
  const present = values.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)

  if (present.length === 0) return null
  if (present.length !== 3) {
    throw new Error(
      'Twilio configuration is incomplete: set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_MESSAGING_SERVICE_SID, or none of them',
    )
  }

  const [accountSid, authToken, messagingServiceSid] = values as [string, string, string]
  return {
    accountSid: accountSid.trim(),
    authToken: authToken.trim(),
    messagingServiceSid: messagingServiceSid.trim(),
  }
}

export function getWebEnv(env: NodeJS.ProcessEnv = process.env): WebEnv {
  const parsed = parseWithSchema(webSchema, env)
  const appUrl = parseAppUrl(parsed.APP_URL, env.NODE_ENV)

  return {
    appUrl,
    supabaseUrl: parsed.SUPABASE_URL,
    supabaseAnonKey: parsed.SUPABASE_ANON_KEY,
    supabaseServiceRoleKey: parsed.SUPABASE_SERVICE_ROLE_KEY,
    piiEncryptionKey: parsePii(parsed.PII_ENCRYPTION_KEY),
    telegramBotToken: parsed.TELEGRAM_BOT_TOKEN,
    telegramBotUsername: parsed.TELEGRAM_BOT_USERNAME,
    telegramWebhookSecret: parsed.TELEGRAM_WEBHOOK_SECRET,
    twilio: parseTwilio(env),
  }
}

export function getWorkerEnv(env: NodeJS.ProcessEnv = process.env): WorkerEnv {
  const parsed = parseWithSchema(workerSchema, env)
  const appUrl = parseAppUrl(parsed.APP_URL, env.NODE_ENV)

  return {
    appUrl,
    supabaseUrl: parsed.SUPABASE_URL,
    supabaseServiceRoleKey: parsed.SUPABASE_SERVICE_ROLE_KEY,
    piiEncryptionKey: parsePii(parsed.PII_ENCRYPTION_KEY),
    telegramBotToken: parsed.TELEGRAM_BOT_TOKEN,
    twilio: parseTwilio(env),
  }
}

export function buildCsp(nonce: string, isDev: boolean): string {
  const scriptSrc = `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`

  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self' wss://api.derivws.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ')
}
