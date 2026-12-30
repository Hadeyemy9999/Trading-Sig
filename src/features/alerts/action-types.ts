import { z } from 'zod'
import { e164PhoneSchema, smsCodeSchema } from '@/lib/validation'

export const smsCodeRequestSchema = z.object({ phone: e164PhoneSchema }).strict()
export const smsCodeVerifySchema = z.object({ code: smsCodeSchema }).strict()

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } }

export const TELEGRAM_LINK_TTL_MS = 10 * 60_000
