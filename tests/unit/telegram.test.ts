import { describe, expect, it, vi } from 'vitest'
import { hashToken } from '@/lib/crypto'
import {
  buildTelegramStartLink,
  parseStartToken,
  processTelegramUpdate,
  type TelegramUpdate,
  type TelegramUpdateDeps,
} from '@/features/alerts/telegram'

const now = new Date('2026-12-29T14:02:00Z')

const startUpdate: TelegramUpdate = {
  update_id: 1,
  message: {
    chat: { id: 99 },
    from: { username: 'trader' },
    text: '/start abc_DEF-123',
  },
}

function makeDeps(overrides: Partial<TelegramUpdateDeps> = {}) {
  const claimUpdate = vi.fn(async () => true)
  const redeem = vi.fn(async () => 'linked' as const)
  return { claimUpdate, redeem, ...overrides }
}

describe('buildTelegramStartLink', () => {
  it('builds the deep link for the bot and token', () => {
    expect(buildTelegramStartLink('BellwetherBot', 'abc_DEF-123')).toBe(
      'https://t.me/BellwetherBot?start=abc_DEF-123',
    )
  })
})

describe('parseStartToken', () => {
  it.each([
    ['/start abc_DEF-123', 'abc_DEF-123'],
    ['/start@BellwetherBot abc_DEF-123', 'abc_DEF-123'],
    ['  /start abc_DEF-123  ', 'abc_DEF-123'],
  ])('parses %s', (text, expected) => {
    expect(parseStartToken(text)).toBe(expected)
  })

  it.each([
    '/start',
    '/start@BellwetherBot',
    'hello',
    '',
    undefined,
    '/start ' + 'a'.repeat(65),
    '/start bad token',
  ])('rejects %s', (text) => {
    expect(parseStartToken(text)).toBeNull()
  })
})

describe('processTelegramUpdate', () => {
  it('claims a new update, redeems a valid token once, and returns linked', async () => {
    const deps = makeDeps()

    await expect(processTelegramUpdate(startUpdate, deps, now)).resolves.toBe('linked')

    expect(deps.claimUpdate).toHaveBeenCalledTimes(1)
    expect(deps.claimUpdate).toHaveBeenCalledWith(1)
    expect(deps.redeem).toHaveBeenCalledTimes(1)
    expect(deps.redeem).toHaveBeenCalledWith({
      tokenHash: hashToken('abc_DEF-123'),
      chatId: '99',
      username: 'trader',
      now,
    })
  })

  it('returns ignored for a duplicate update without redeeming', async () => {
    const deps = makeDeps({ claimUpdate: vi.fn(async () => false) })

    await expect(processTelegramUpdate(startUpdate, deps, now)).resolves.toBe('ignored')

    expect(deps.claimUpdate).toHaveBeenCalledTimes(1)
    expect(deps.redeem).not.toHaveBeenCalled()
  })

  it('maps an invalid token to expired and a chat conflict to chat_in_use', async () => {
    const invalidDeps = makeDeps({ redeem: vi.fn(async () => 'invalid' as const) })
    await expect(processTelegramUpdate(startUpdate, invalidDeps, now)).resolves.toBe('expired')

    const conflictDeps = makeDeps({ redeem: vi.fn(async () => 'chat_in_use' as const) })
    await expect(processTelegramUpdate(startUpdate, conflictDeps, now)).resolves.toBe(
      'chat_in_use',
    )
  })

  it('claims a non-start message and ignores it without redeeming', async () => {
    const deps = makeDeps()
    const update: TelegramUpdate = {
      update_id: 2,
      message: { chat: { id: 99 }, from: { username: 'trader' }, text: 'hello' },
    }

    await expect(processTelegramUpdate(update, deps, now)).resolves.toBe('ignored')

    expect(deps.claimUpdate).toHaveBeenCalledWith(2)
    expect(deps.redeem).not.toHaveBeenCalled()
  })

  it('ignores a malformed update before claiming it', async () => {
    const deps = makeDeps()
    const malformed = { update_id: 'not-a-number', message: {} } as unknown as TelegramUpdate

    await expect(processTelegramUpdate(malformed, deps, now)).resolves.toBe('ignored')

    expect(deps.claimUpdate).not.toHaveBeenCalled()
    expect(deps.redeem).not.toHaveBeenCalled()
  })
})
