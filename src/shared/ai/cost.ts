import { AI_MODELS, DEFAULT_AI_MODEL, type AiModelId } from './models'

/** Hard limit for AI spend per offer (Id 23). */
export const AI_COST_CAP_USD = 5

/**
 * Haiku 5.5 costs five times as much for a request whose prompt is over 100,000 tokens (cache
 * reads and writes count towards the length); about 95 pictures in one round.
 */
const HAIKU_LONG_PROMPT_TOKENS = 100_000
const HAIKU_LONG_PROMPT_FACTOR = 5

export interface TokenUsage {
  input_tokens: number
  output_tokens: number
  cache_creation_input_tokens?: number | null
  cache_read_input_tokens?: number | null
}

/** What one request cost at the list prices of the model that answered it. */
export function costUsd(usage: TokenUsage, model: AiModelId = DEFAULT_AI_MODEL): number {
  const price = (AI_MODELS.find((m) => m.id === model) ?? AI_MODELS[0]).price
  const cacheWrite = usage.cache_creation_input_tokens ?? 0
  const cacheRead = usage.cache_read_input_tokens ?? 0
  const promptTokens = usage.input_tokens + cacheWrite + cacheRead
  const factor =
    model === 'claude-haiku-5-5' && promptTokens > HAIKU_LONG_PROMPT_TOKENS
      ? HAIKU_LONG_PROMPT_FACTOR
      : 1
  return (
    ((usage.input_tokens * price.input +
      usage.output_tokens * price.output +
      cacheWrite * price.cacheWrite +
      cacheRead * price.cacheRead) *
      factor) /
    1_000_000
  )
}

/**
 * Below one dollar with tenths of a cent: a round on the cheapest model costs less than a cent
 * and would otherwise not show at all.
 */
export function formatUsd(amount: number): string {
  return `${amount.toFixed(amount < 1 ? 3 : 2).replace('.', ',')} USD`
}
