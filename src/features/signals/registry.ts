import { XAUUSD_DONCHIAN_V1 } from './strategies/donchian-ema-breakout'
import type { StrategyDefinition } from './types'

const STRATEGIES: readonly StrategyDefinition[] = [XAUUSD_DONCHIAN_V1]

export const ACTIVE_STRATEGY = XAUUSD_DONCHIAN_V1

export function getStrategy(version: string): StrategyDefinition | null {
  return STRATEGIES.find((strategy) => strategy.version === version) ?? null
}
