/** Hard limit for AI spend per offer (Id 23). */
export const AI_COST_CAP_USD = 5

/** USD per million tokens for claude-opus-5-5 (Anthropic list prices, 2026-10). */
const PRICE = { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 }

export interface TokenUsage {
  input_tokens: number
  output_tokens: number
  cache_creation_input_tokens?: number | null
  cache_read_input_tokens?: number | null
}

export function costUsd(usage: TokenUsage): number {
  return (
    (usage.input_tokens * PRICE.input +
      usage.output_tokens * PRICE.output +
      (usage.cache_creation_input_tokens ?? 0) * PRICE.cacheWrite +
      (usage.cache_read_input_tokens ?? 0) * PRICE.cacheRead) /
    1_000_000
  )
}

export function formatUsd(amount: number): string {
  return `${amount.toFixed(2).replace('.', ',')} USD`
}
