import type { Lang } from '../lang'

/**
 * The models the app can use (docs/reqs.txt Ids 33, 37). One model does every AI task, chosen
 * in Einstellungen (config.json `aiModel`), not in the wizard.
 * Prices: list prices in USD per million tokens. Anthropic read 2026-11-30 (fast mode
 * 2026-12-02); OpenAI read 2026-12-12 from developers.openai.com/api/docs/pricing (Standard
 * tier, cache write: the 30-minute write at 1.25 times input, which the app never asks for).
 * longPrompt: a prompt over `above` tokens (cache reads and writes count towards it) makes the
 * whole request cost `input` times as much for input and `output` times for output.
 */
export const AI_MODELS = [
  {
    id: 'claude-opus-5-5',
    provider: 'anthropic',
    label: { de: 'Opus', nb: 'Opus' },
    price: { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 }
  },
  {
    // the same model in fast mode: up to 2.5 times the output speed at twice the price (Id 37)
    id: 'claude-opus-5-5-fast',
    provider: 'anthropic',
    label: { de: 'Opus schnell', nb: 'Opus rask' },
    price: { input: 8, output: 40, cacheWrite: 10, cacheRead: 0.4 }
  },
  {
    id: 'claude-sonnet-5-5',
    provider: 'anthropic',
    label: { de: 'Sonnet', nb: 'Sonnet' },
    price: { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 }
  },
  {
    id: 'claude-haiku-5-5',
    provider: 'anthropic',
    label: { de: 'Haiku', nb: 'Haiku' },
    price: { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 },
    longPrompt: { above: 100_000, input: 5, output: 5 }
  },
  {
    // OpenAI (Id 33): vision, structured outputs, reasoning effort; "balances intelligence and cost"
    id: 'gpt-6.2-sol',
    provider: 'openai',
    label: { de: 'GPT-6.2 Sol', nb: 'GPT-6.2 Sol' },
    price: { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
    longPrompt: { above: 272_000, input: 2, output: 1.5 }
  }
] as const satisfies readonly AiModel[]

interface AiModel {
  id: string
  provider: AiProvider
  label: Record<Lang, string>
  price: { input: number; output: number; cacheWrite: number; cacheRead: number }
  longPrompt?: { above: number; input: number; output: number }
}

export type AiModelId = (typeof AI_MODELS)[number]['id']

/** Whose API answers: Anthropic (the default for every task, Id 37) or OpenAI (Id 33). */
export type AiProvider = 'anthropic' | 'openai'

export function aiProvider(id: AiModelId): AiProvider {
  return AI_MODELS.find((model) => model.id === id)?.provider ?? 'anthropic'
}

/**
 * What a model id of the app means in an Anthropic request: the fast entry is Opus with the request
 * parameter `speed: "fast"` (no beta header needed on Opus 5.5). Every AI call goes through this.
 */
export function apiModelParams(id: AiModelId): {
  model: string
  speed?: 'fast'
} {
  return id === 'claude-opus-5-5-fast' ? { model: 'claude-opus-5-5', speed: 'fast' } : { model: id }
}

/**
 * What the AI does: the draft (every round), eBay's category and item specifics, the price
 * proposal, the set of pictures, and the text review (Id 36).
 */
export type AiTask = 'draft' | 'details' | 'price' | 'pictures' | 'review'

/**
 * The model of every AI task until I choose another in Einstellungen (Id 37, measured
 * 2026-12-02): Opus at standard speed, since cheaper models were worse.
 */
export const DEFAULT_AI_MODEL: AiModelId = 'claude-opus-5-5'

/** The model stored in config.json; anything missing or unknown is the default. */
export function resolveAiModel(stored: unknown): AiModelId {
  return AI_MODELS.some((model) => model.id === stored) ? (stored as AiModelId) : DEFAULT_AI_MODEL
}

/**
 * Short name for the UI in the language of the place (Id 40), e.g. "Opus schnell" or "Opus
 * rask"; an id the app no longer knows is shown as it is.
 */
export function aiModelLabel(id: string, lang: Lang = 'de'): string {
  return AI_MODELS.find((model) => model.id === id)?.label[lang] ?? id
}
