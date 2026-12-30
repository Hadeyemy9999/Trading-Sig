import { getWebEnv } from '@/lib/env'

export type DeliveryState =
  | 'not_set_up'
  | 'off'
  | 'not_sent'
  | 'pending'
  | 'sending'
  | 'sent'
  | 'delivered'
  | 'failed'

export type DeliveryView = {
  channel: 'telegram' | 'sms'
  state: DeliveryState
}

export type AlertSettings = {
  telegram: { connected: boolean; enabled: boolean; username: string | null }
  sms: { verified: boolean; last4: string | null; enabled: boolean }
  smsAvailable: boolean
}

export type DeliveryRowInput = {
  signalId: string
  channel: 'telegram' | 'sms'
  status: 'pending' | 'sending' | 'sent' | 'delivered' | 'failed'
}

const CHANNELS = ['telegram', 'sms'] as const

export function buildDeliveryViews(
  settings: AlertSettings,
  rows: DeliveryRowInput[],
  signalIds: string[],
): Record<string, DeliveryView[]> {
  const rowStates = new Map<string, DeliveryState>()
  for (const row of rows) {
    rowStates.set(`${row.signalId}:${row.channel}`, row.status)
  }

  const result: Record<string, DeliveryView[]> = {}
  for (const signalId of signalIds) {
    result[signalId] = CHANNELS.map((channel) => {
      const configured =
        channel === 'telegram' ? settings.telegram.connected : settings.sms.verified
      if (!configured) return { channel, state: 'not_set_up' }

      const enabled = channel === 'telegram' ? settings.telegram.enabled : settings.sms.enabled
      if (!enabled) return { channel, state: 'off' }

      return { channel, state: rowStates.get(`${signalId}:${channel}`) ?? 'not_sent' }
    })
  }

  return result
}

async function adminClient() {
  const { createAdminSupabaseClient } = await import('@/lib/supabase/admin')
  return createAdminSupabaseClient()
}

export async function getAlertSettings(userId: string): Promise<AlertSettings> {
  const admin = await adminClient()
  const [preferencesResult, linkResult, destinationResult] = await Promise.all([
    admin
      .from('alert_preferences')
      .select('telegram_enabled, sms_enabled')
      .eq('user_id', userId)
      .maybeSingle(),
    admin
      .from('telegram_links')
      .select('telegram_username')
      .eq('user_id', userId)
      .maybeSingle(),
    admin.from('sms_destinations').select('phone_last4').eq('user_id', userId).maybeSingle(),
  ])

  if (preferencesResult.error || linkResult.error || destinationResult.error) {
    throw new Error('Failed to load alert settings')
  }

  const preferences = preferencesResult.data
  const link = linkResult.data
  const destination = destinationResult.data

  return {
    telegram: {
      connected: link !== null,
      enabled: preferences?.telegram_enabled ?? false,
      username: link?.telegram_username ?? null,
    },
    sms: {
      verified: destination !== null,
      last4: destination?.phone_last4 ?? null,
      enabled: preferences?.sms_enabled ?? false,
    },
    smsAvailable: getWebEnv().twilio !== null,
  }
}

export async function getDeliveryViews(
  userId: string,
  signalIds: string[],
): Promise<Record<string, DeliveryView[]>> {
  if (signalIds.length === 0) return {}

  const admin = await adminClient()
  const settings = await getAlertSettings(userId)
  const { data, error } = await admin
    .from('deliveries')
    .select('signal_id, channel, status')
    .eq('user_id', userId)
    .in('signal_id', signalIds)

  if (error) throw new Error('Failed to load deliveries')

  const rows: DeliveryRowInput[] = (data ?? []).map((row) => ({
    signalId: row.signal_id,
    channel: row.channel,
    status: row.status,
  }))

  return buildDeliveryViews(settings, rows, signalIds)
}
