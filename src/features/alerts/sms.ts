import { randomInt } from 'node:crypto'

export const SMS_CODE_TTL_MS = 10 * 60_000
export const SMS_CODE_MAX_ATTEMPTS = 5
export const SMS_RATE_WINDOW_MS = 15 * 60_000
export const SMS_RATE_LIMIT = 3

export function generateSmsCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0')
}

export function canRequestSmsCode(recentCount: number): boolean {
  return recentCount < SMS_RATE_LIMIT
}
