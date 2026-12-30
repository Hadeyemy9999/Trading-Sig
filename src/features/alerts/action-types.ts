import { z } from 'zod'
import { e164PhoneSchema, smsCodeSchema } from '@/lib/validation'

export const smsCodeRequestSchema = z.object({ phone: e164PhoneSchema }).strict()
export const smsCodeVerifySchema = z.object({ code: smsCodeSchema }).strict()
export const setChannelEnabledSchema = z
  .object({ channel: z.enum(['telegram', 'sms']), enabled: z.boolean() })
  .strict()

export type SetChannelEnabledInput = { channel: 'telegram' | 'sms'; enabled: boolean }

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } }

export type TelegramPanelActions = {
  createLink: () => Promise<ActionResult<{ url: string }>>
  disconnect: () => Promise<ActionResult<{ disconnected: true }>>
  setEnabled: (input: SetChannelEnabledInput) => Promise<ActionResult<SetChannelEnabledInput>>
}

export type SmsPanelActions = {
  sendCode: (input: { phone: string }) => Promise<ActionResult<{ last4: string }>>
  verifyCode: (input: { code: string }) => Promise<ActionResult<{ last4: string }>>
  setEnabled: (input: SetChannelEnabledInput) => Promise<ActionResult<SetChannelEnabledInput>>
}

export const TELEGRAM_LINK_TTL_MS = 10 * 60_000
