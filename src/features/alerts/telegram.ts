import { z } from 'zod'
import { hashToken } from '@/lib/crypto'

export { AlertSendError } from './providers'

const MAX_START_TOKEN_LENGTH = 64

export const telegramUpdateSchema = z.object({
  update_id: z.number().int(),
  message: z
    .object({
      chat: z.object({ id: z.union([z.number(), z.string()]) }),
      from: z.object({ username: z.string().nullish() }).nullish(),
      text: z.string().nullish(),
    })
    .optional(),
})

export type TelegramUpdate = z.infer<typeof telegramUpdateSchema>

export type TelegramUpdateDeps = {
  claimUpdate(updateId: number): Promise<boolean>
  redeem(input: {
    tokenHash: string
    chatId: string
    username: string | null
    now: Date
  }): Promise<'linked' | 'invalid' | 'chat_in_use'>
}

export function buildTelegramStartLink(botUsername: string, token: string): string {
  return `https://t.me/${encodeURIComponent(botUsername)}?start=${encodeURIComponent(token)}`
}

export function parseStartToken(text: string | undefined): string | null {
  if (typeof text !== 'string') return null
  const match = /^\/start(?:@[A-Za-z0-9_]+)?\s+(\S+)$/.exec(text.trim())
  if (!match) return null

  const token = match[1]
  if (!token || token.length > MAX_START_TOKEN_LENGTH) return null
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null
  return token
}

export async function processTelegramUpdate(
  update: TelegramUpdate,
  deps: TelegramUpdateDeps,
  now: Date,
): Promise<'linked' | 'expired' | 'chat_in_use' | 'ignored'> {
  const parsedUpdate = telegramUpdateSchema.safeParse(update)
  if (!parsedUpdate.success) return 'ignored'
  const validUpdate = parsedUpdate.data

  const claimed = await deps.claimUpdate(validUpdate.update_id)
  if (!claimed) return 'ignored'

  const message = validUpdate.message
  const chatId = message?.chat.id
  const token = parseStartToken(message?.text ?? undefined)
  if (!message || chatId === undefined || token === null) return 'ignored'

  const username = message.from?.username ?? null
  const outcome = await deps.redeem({
    tokenHash: hashToken(token),
    chatId: String(chatId),
    username,
    now,
  })

  if (outcome === 'linked') return 'linked'
  if (outcome === 'chat_in_use') return 'chat_in_use'
  return 'expired'
}
