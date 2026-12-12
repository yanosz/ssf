import { AI_MODELS, type AiModelId } from './models'

/** Hard limit for AI spend per offer (Id 23). */
export const AI_COST_CAP_USD = 5

export interface TokenUsage {
  input_tokens: number
  output_tokens: number
  cache_creation_input_tokens?: number | null
  cache_read_input_tokens?: number | null
}

/**
 * What one request cost at the list prices of the model that answered it. A long prompt costs
 * more on some models (`longPrompt` in models.ts): Haiku five times over 100,000 tokens (about
 * 95 pictures in one round), OpenAI twice the input and 1.5 times the output over 272,000.
 */
export function costUsd(usage: TokenUsage, model: AiModelId = 'claude-opus-5-5'): number {
  const entry: (typeof AI_MODELS)[number] = AI_MODELS.find((m) => m.id === model) ?? AI_MODELS[0]
  const { price } = entry
  const cacheWrite = usage.cache_creation_input_tokens ?? 0
  const cacheRead = usage.cache_read_input_tokens ?? 0
  const promptTokens = usage.input_tokens + cacheWrite + cacheRead
  const long = 'longPrompt' in entry && promptTokens > entry.longPrompt.above
  const inputFactor = long ? entry.longPrompt.input : 1
  const outputFactor = long ? entry.longPrompt.output : 1
  return (
    ((usage.input_tokens * price.input +
      cacheWrite * price.cacheWrite +
      cacheRead * price.cacheRead) *
      inputFactor +
      usage.output_tokens * price.output * outputFactor) /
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
