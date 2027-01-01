import type { SupabaseClient } from '@supabase/supabase-js'
import type { AlertMessageSignal } from '@/features/alerts/messages'
import type { Timeframe } from '@/features/market/timeframes'
import { getStrategy } from '@/features/signals/registry'
import { decryptPii } from '@/lib/crypto'
import type { Database } from '@/lib/database.types'
import { logEvent } from '@/lib/log'
import type { StrategyCandidate, Signal } from '@/features/signals/types'
import type {
  ClaimedDelivery,
  DeliveryContext,
  DeliveryStore,
} from './dispatch'
import type { ScanRunInput, SignalStore } from './scan'

type Client = SupabaseClient<Database>
type SignalRow = Database['public']['Tables']['signals']['Row']
type DeliveryRow = Database['public']['Tables']['deliveries']['Row']

const SIGNAL_COLUMNS =
  'id, seq, instrument, timeframe, bar_open_time, direction, entry_price, stop_price, target_price, atr, strategy_version, created_at'

function mapSignalRow(row: SignalRow): Signal {
  return {
    id: row.id,
    seq: Number(row.seq),
    instrument: row.instrument,
    timeframe: row.timeframe as Signal['timeframe'],
    strategyVersion: row.strategy_version,
    barOpenTime: new Date(row.bar_open_time),
    direction: row.direction,
    entryPrice: String(row.entry_price),
    stopPrice: String(row.stop_price),
    targetPrice: String(row.target_price),
    atr: String(row.atr),
    createdAt: new Date(row.created_at),
  }
}

export function createSupabaseSignalStore(client: Client): SignalStore {
  return {
    async saveSignal(candidate: StrategyCandidate): Promise<Signal> {
      const { data, error } = await client
        .from('signals')
        .insert({
          instrument: candidate.instrument,
          timeframe: candidate.timeframe,
          bar_open_time: candidate.barOpenTime.toISOString(),
          direction: candidate.direction,
          entry_price: Number(candidate.entryPrice),
          stop_price: Number(candidate.stopPrice),
          target_price: Number(candidate.targetPrice),
          atr: Number(candidate.atr),
          strategy_version: candidate.strategyVersion,
        })
        .select(SIGNAL_COLUMNS)
        .single()

      if (!error && data) return mapSignalRow(data)

      if (error?.code === '23505') {
        const { data: existing, error: existingError } = await client
          .from('signals')
          .select(SIGNAL_COLUMNS)
          .eq('instrument', candidate.instrument)
          .eq('timeframe', candidate.timeframe)
          .eq('bar_open_time', candidate.barOpenTime.toISOString())
          .eq('strategy_version', candidate.strategyVersion)
          .single()
        if (existingError || !existing) {
          throw new Error('Failed to load existing signal')
        }
        return mapSignalRow(existing)
      }

      throw new Error('Failed to save signal')
    },

    async enqueueDeliveries(signalId: string): Promise<number> {
      const { data, error } = await client.rpc('enqueue_signal_deliveries', {
        p_signal_id: signalId,
      })
      if (error) throw new Error('Failed to enqueue deliveries')
      return typeof data === 'number' ? data : Number(data ?? 0)
    },

    async recordScanRun(input: ScanRunInput): Promise<void> {
      const { error } = await client.from('scan_runs').insert({
        started_at: input.startedAt.toISOString(),
        finished_at: input.finishedAt.toISOString(),
        status: input.status,
        bar_open_time: input.barOpenTime ? input.barOpenTime.toISOString() : null,
        signal_id: input.signalId,
        message: input.message,
      })
      if (error) throw new Error('Failed to record scan run')
    },
  }
}

export type DeliveryStoreEnv = {
  piiEncryptionKey: Buffer
}

export function createSupabaseDeliveryStore(client: Client, env: DeliveryStoreEnv): DeliveryStore {
  async function markDelivery(
    id: string,
    fields: Partial<DeliveryRow>,
  ): Promise<void> {
    const { error } = await client.from('deliveries').update(fields).eq('id', id)
    if (error) throw new Error('Failed to update delivery')
  }

  return {
    async recoverStale(now: Date): Promise<void> {
      const cutoff = new Date(now.getTime() - 5 * 60_000).toISOString()
      const nowIso = now.toISOString()

      const { data: failedRows, error: failedError } = await client
        .from('deliveries')
        .update({
          status: 'failed',
          last_error: 'worker_interrupted',
          updated_at: nowIso,
        })
        .eq('status', 'sending')
        .gte('attempt_count', 5)
        .lt('updated_at', cutoff)
        .select('id')
      if (failedError) throw new Error('Failed to recover stale deliveries')

      const { data: pendingRows, error: pendingError } = await client
        .from('deliveries')
        .update({
          status: 'pending',
          next_attempt_at: nowIso,
          updated_at: nowIso,
        })
        .eq('status', 'sending')
        .lt('attempt_count', 5)
        .lt('updated_at', cutoff)
        .select('id')
      if (pendingError) throw new Error('Failed to recover stale deliveries')

      logEvent('info', 'stale_deliveries_recovered', {
        failed: failedRows?.length ?? 0,
        requeued: pendingRows?.length ?? 0,
      })
    },

    async claimDue(now: Date, limit: number): Promise<ClaimedDelivery[]> {
      void now
      const { data, error } = await client.rpc('claim_deliveries', { p_limit: limit })
      if (error) throw new Error('Failed to claim deliveries')
      return (data ?? []).map((row) => ({
        id: row.id,
        signalId: row.signal_id,
        userId: row.user_id,
        channel: row.channel,
        attemptCount: Number(row.attempt_count),
      }))
    },

    async loadContext(delivery: ClaimedDelivery): Promise<DeliveryContext> {
      const { data: signalRow, error: signalError } = await client
        .from('signals')
        .select('instrument, timeframe, bar_open_time, direction, entry_price, strategy_version')
        .eq('id', delivery.signalId)
        .maybeSingle()
      if (signalError || !signalRow) throw new Error('Signal unavailable')

      const signal: AlertMessageSignal = {
        instrument: signalRow.instrument,
        timeframe: signalRow.timeframe as Timeframe,
        barOpenTime: new Date(signalRow.bar_open_time),
        direction: signalRow.direction,
        entryPrice: String(signalRow.entry_price),
        durationMinutes: getStrategy(signalRow.strategy_version)?.durationMinutes ?? null,
      }

      const { data: preferences, error: preferencesError } = await client
        .from('alert_preferences')
        .select('telegram_enabled, sms_enabled')
        .eq('user_id', delivery.userId)
        .maybeSingle()
      if (preferencesError) throw new Error('Preferences unavailable')

      if (delivery.channel === 'telegram') {
        if (!preferences?.telegram_enabled) {
          return { delivery, signal, destination: null }
        }
        const { data: link, error: linkError } = await client
          .from('telegram_links')
          .select('chat_id')
          .eq('user_id', delivery.userId)
          .maybeSingle()
        if (linkError) throw new Error('Destination unavailable')
        if (!link) return { delivery, signal, destination: null }
        return { delivery, signal, destination: { kind: 'telegram', chatId: link.chat_id } }
      }

      if (!preferences?.sms_enabled) {
        return { delivery, signal, destination: null }
      }
      const { data: sms, error: smsError } = await client
        .from('sms_destinations')
        .select('phone_ciphertext')
        .eq('user_id', delivery.userId)
        .maybeSingle()
      if (smsError || !sms) throw new Error('Destination unavailable')

      let phoneE164: string
      try {
        phoneE164 = decryptPii(sms.phone_ciphertext, env.piiEncryptionKey)
      } catch {
        throw new Error('Destination unavailable')
      }
      if (!phoneE164) throw new Error('Destination unavailable')

      return { delivery, signal, destination: { kind: 'sms', phoneE164 } }
    },

    async markSent(id: string, providerMessageId: string, now: Date): Promise<void> {
      await markDelivery(id, {
        status: 'sent',
        provider_message_id: providerMessageId,
        last_error: null,
        updated_at: now.toISOString(),
      })
    },

    async markPending(
      id: string,
      error: string,
      nextAttemptAt: Date,
      now: Date,
    ): Promise<void> {
      await markDelivery(id, {
        status: 'pending',
        next_attempt_at: nextAttemptAt.toISOString(),
        last_error: error,
        updated_at: now.toISOString(),
      })
    },

    async markFailed(id: string, error: string, now: Date): Promise<void> {
      await markDelivery(id, {
        status: 'failed',
        last_error: error,
        updated_at: now.toISOString(),
      })
    },
  }
}
