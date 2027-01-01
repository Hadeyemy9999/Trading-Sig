export const CHART_TIMEFRAMES = ['1m', '5m', '15m'] as const

export type ChartTimeframe = (typeof CHART_TIMEFRAMES)[number]
export type Timeframe = ChartTimeframe | '1h'

const TIMEFRAME_MS: Record<Timeframe, number> = {
  '1m': 60_000,
  '5m': 300_000,
  '15m': 900_000,
  '1h': 3_600_000,
}

const DERIV_GRANULARITY: Record<Timeframe, number> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
}

export function timeframeMs(timeframe: Timeframe): number {
  return TIMEFRAME_MS[timeframe] ?? TIMEFRAME_MS['1m']
}

export function derivGranularity(timeframe: Timeframe): number {
  return DERIV_GRANULARITY[timeframe] ?? DERIV_GRANULARITY['1m']
}

export function timeframeLabel(timeframe: Timeframe): string {
  switch (timeframe) {
    case '1m':
      return '1-minute'
    case '5m':
      return '5-minute'
    case '15m':
      return '15-minute'
    case '1h':
      return '1-hour'
  }
}

export function timeframeShort(timeframe: Timeframe): string {
  switch (timeframe) {
    case '1m':
      return '1M'
    case '5m':
      return '5M'
    case '15m':
      return '15M'
    case '1h':
      return '1H'
  }
}
