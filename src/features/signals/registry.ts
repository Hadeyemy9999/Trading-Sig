import { XAUUSD_DONCHIAN_V1 } from './strategies/donchian-ema-breakout'
import { EMA_CROSS_V1, EMA_CROSS_V1_CONFIG } from './strategies/ema-cross'
import type { StrategyDefinition } from './types'

const STRATEGIES: readonly StrategyDefinition[] = [XAUUSD_DONCHIAN_V1, EMA_CROSS_V1]

export const ACTIVE_STRATEGY = EMA_CROSS_V1
export const ACTIVE_STRATEGY_CONFIG = EMA_CROSS_V1_CONFIG

export function getStrategy(version: string): StrategyDefinition | null {
  return STRATEGIES.find((strategy) => strategy.version === version) ?? null
}
