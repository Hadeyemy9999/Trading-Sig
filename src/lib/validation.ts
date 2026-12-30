import { z } from 'zod'

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email())

export const e164PhoneSchema = z.string().regex(/^\+[1-9]\d{7,14}$/)

export const smsCodeSchema = z.string().regex(/^\d{6}$/)

export const telegramUsernameSchema = z.string().regex(/^[A-Za-z][A-Za-z0-9_]{4,31}$/)
