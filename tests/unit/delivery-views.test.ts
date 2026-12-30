import { describe, expect, it } from 'vitest'
import { buildDeliveryViews, type AlertSettings } from '@/features/alerts/queries'

const allOn: AlertSettings = {
  telegram: { connected: true, enabled: true, username: 'trader' },
  sms: { verified: true, last4: '0123', enabled: true },
  smsAvailable: true,
}

const statuses = ['pending', 'sending', 'sent', 'delivered', 'failed'] as const

describe('buildDeliveryViews', () => {
  it('returns not_sent for an on channel with no row and not_set_up for a missing destination', () => {
    const settings: AlertSettings = {
      telegram: { connected: true, enabled: true, username: null },
      sms: { verified: false, last4: null, enabled: true },
      smsAvailable: false,
    }

    expect(buildDeliveryViews(settings, [], ['s1'])).toEqual({
      s1: [
        { channel: 'telegram', state: 'not_sent' },
        { channel: 'sms', state: 'not_set_up' },
      ],
    })
  })

  it('returns off for a configured channel that is turned off, even with an old row', () => {
    const settings: AlertSettings = {
      telegram: { connected: true, enabled: false, username: 'trader' },
      sms: { verified: true, last4: '0123', enabled: false },
      smsAvailable: true,
    }
    const rows = [
      { signalId: 's1', channel: 'telegram' as const, status: 'delivered' as const },
      { signalId: 's1', channel: 'sms' as const, status: 'failed' as const },
    ]

    expect(buildDeliveryViews(settings, rows, ['s1'])).toEqual({
      s1: [
        { channel: 'telegram', state: 'off' },
        { channel: 'sms', state: 'off' },
      ],
    })
  })

  it.each(statuses)('maps a %s row to the same state for every signal ID and channel', (status) => {
    const rows = ['s1', 's2'].flatMap((signalId) => [
      { signalId, channel: 'telegram' as const, status },
      { signalId, channel: 'sms' as const, status },
    ])

    const views = buildDeliveryViews(allOn, rows, ['s1', 's2'])

    expect(views.s1).toEqual([
      { channel: 'telegram', state: status },
      { channel: 'sms', state: status },
    ])
    expect(views.s2).toEqual([
      { channel: 'telegram', state: status },
      { channel: 'sms', state: status },
    ])
  })

  it('always returns Telegram first and SMS second, even with no rows', () => {
    const views = buildDeliveryViews(allOn, [], ['s1', 's2'])

    for (const signalId of ['s1', 's2']) {
      expect(views[signalId]?.map((view) => view.channel)).toEqual(['telegram', 'sms'])
      expect(views[signalId]?.map((view) => view.state)).toEqual(['not_sent', 'not_sent'])
    }
  })
})
