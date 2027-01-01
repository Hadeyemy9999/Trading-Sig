export type MarketInstrument = {
  instrument: string
  symbol: string
}

/** Deriv public feed instruments. The worker and the Market Tracker scan all of them. */
export const MARKET_INSTRUMENTS: readonly MarketInstrument[] = [
  { instrument: 'EUR/USD', symbol: 'frxEURUSD' },
  { instrument: 'GBP/USD', symbol: 'frxGBPUSD' },
  { instrument: 'USD/JPY', symbol: 'frxUSDJPY' },
  { instrument: 'AUD/USD', symbol: 'frxAUDUSD' },
  { instrument: 'USD/CAD', symbol: 'frxUSDCAD' },
  { instrument: 'USD/CHF', symbol: 'frxUSDCHF' },
  { instrument: 'NZD/USD', symbol: 'frxNZDUSD' },
  { instrument: 'EUR/GBP', symbol: 'frxEURGBP' },
  { instrument: 'EUR/JPY', symbol: 'frxEURJPY' },
  { instrument: 'GBP/JPY', symbol: 'frxGBPJPY' },
  { instrument: 'AUD/JPY', symbol: 'frxAUDJPY' },
  { instrument: 'XAU/USD', symbol: 'frxXAUUSD' },
  { instrument: 'BTC/USD', symbol: 'cryBTCUSD' },
  { instrument: 'ETH/USD', symbol: 'cryETHUSD' },
]

export const MARKET_INSTRUMENT_NAMES: readonly string[] = MARKET_INSTRUMENTS.map(
  (item) => item.instrument,
)

export const DEFAULT_INSTRUMENT = 'EUR/USD'

const SYMBOL_BY_INSTRUMENT = new Map(
  MARKET_INSTRUMENTS.map((item) => [item.instrument, item.symbol]),
)

export function derivSymbolFor(instrument: string): string | null {
  return SYMBOL_BY_INSTRUMENT.get(instrument) ?? null
}
