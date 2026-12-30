import type { Database } from '@/lib/database.types'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { SIGNAL_PAGE_SIZE, toSignalPage } from './pagination'
import type { Signal } from './types'

export type ScanRun = {
  id: string
  status: 'succeeded' | 'failed'
  finishedAt: Date
  barOpenTime: Date | null
  signalId: string | null
}

type SignalRow = Database['public']['Tables']['signals']['Row']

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

export async function listRecentSignals(limit: number): Promise<Signal[]> {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase
    .from('signals')
    .select(
      'id, seq, instrument, timeframe, bar_open_time, direction, entry_price, stop_price, target_price, atr, strategy_version, created_at',
    )
    .order('seq', { ascending: false })
    .limit(limit)

  if (error) throw new Error('Failed to load signals')
  return (data ?? []).map(mapSignalRow)
}

export async function listSignalPage(input: {
  cursor: number | null
  pageSize?: number
}): Promise<{ items: Signal[]; nextCursor: number | null }> {
  const pageSize = input.pageSize ?? SIGNAL_PAGE_SIZE
  const supabase = await createServerSupabaseClient()
  const base = supabase
    .from('signals')
    .select(
      'id, seq, instrument, timeframe, bar_open_time, direction, entry_price, stop_price, target_price, atr, strategy_version, created_at',
    )
  const filtered = input.cursor === null ? base : base.lt('seq', input.cursor)
  const { data, error } = await filtered
    .order('seq', { ascending: false })
    .limit(pageSize + 1)

  if (error) throw new Error('Failed to load signals')
  return toSignalPage((data ?? []).map(mapSignalRow), pageSize)
}

export async function getLatestScanRun(): Promise<ScanRun | null> {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase
    .from('scan_runs')
    .select('id, status, finished_at, bar_open_time, signal_id')
    .order('finished_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) throw new Error('Failed to load scan status')
  if (!data) return null

  return {
    id: data.id,
    status: data.status,
    finishedAt: new Date(data.finished_at),
    barOpenTime: data.bar_open_time ? new Date(data.bar_open_time) : null,
    signalId: data.signal_id,
  }
}
