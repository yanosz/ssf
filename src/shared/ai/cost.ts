import type { AiCostByProvider, Offer } from '../types'
import { AI_MODELS, aiProvider, type AiModelId } from './models'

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

/** No AI cost yet. */
export const NO_AI_COST: AiCostByProvider = { anthropic: 0, openai: 0 }

/** What one request cost, under the provider of the model that answered it (Id 23). */
export function callCost(usage: TokenUsage, model: AiModelId): AiCostByProvider {
  return { ...NO_AI_COST, [aiProvider(model)]: costUsd(usage, model) }
}

export function addCosts(a: AiCostByProvider, b: AiCostByProvider): AiCostByProvider {
  return { anthropic: a.anthropic + b.anthropic, openai: a.openai + b.openai }
}

export function totalUsd(cost: AiCostByProvider): number {
  return cost.anthropic + cost.openai
}

function amount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
}

/**
 * An offer's AI cost per provider as read from its file (Id 23). Offers from before OpenAI
 * (2026-12-12) have none: their whole aiCostUsd was Anthropic's, the only provider then.
 */
export function storedCostByProvider(stored: unknown, aiCostUsd: number): AiCostByProvider {
  if (!stored || typeof stored !== 'object') return { ...NO_AI_COST, anthropic: aiCostUsd }
  const raw = stored as Record<string, unknown>
  return { anthropic: amount(raw.anthropic), openai: amount(raw.openai) }
}

/**
 * Below one dollar with tenths of a cent: a round on the cheapest model costs less than a cent
 * and would otherwise not show at all.
 */
export function formatUsd(amount: number): string {
  return `${formatAmount(amount)} USD`
}

function formatAmount(amount: number): string {
  return amount.toFixed(amount < 1 ? 3 : 2).replace('.', ',')
}

/**
 * What an offer's AI calls cost, e.g. "0,373 USD"; once OpenAI has cost something too, with the
 * split: "0,373 USD (Anthropic 0,362, OpenAI 0,011)" (Id 23). Provider names need no translation.
 */
export function formatAiCost(offer: Pick<Offer, 'aiCostUsd' | 'aiCostByProvider'>): string {
  const total = formatUsd(offer.aiCostUsd)
  const { anthropic, openai } = offer.aiCostByProvider
  if (openai <= 0) return total
  return `${total} (Anthropic ${formatAmount(anthropic)}, OpenAI ${formatAmount(openai)})`
}
