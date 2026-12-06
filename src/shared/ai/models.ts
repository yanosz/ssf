import type { Lang } from '../lang'

/**
 * The models the app can use and which one does what (docs/reqs.txt Ids 33, 37). Which model
 * does a task is set in ai-models.json in the repo root, not in the wizard.
 * Prices: Anthropic list prices in USD per million tokens, read 2026-11-30 (fast mode
 * 2026-12-02).
 */
export const AI_MODELS = [
  {
    id: 'claude-opus-5-5',
    label: { de: 'Opus', nb: 'Opus' },
    price: { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 }
  },
  {
    // the same model in fast mode: up to 2.5 times the output speed at twice the price (Id 37)
    id: 'claude-opus-5-5-fast',
    label: { de: 'Opus schnell', nb: 'Opus rask' },
    price: { input: 8, output: 40, cacheWrite: 10, cacheRead: 0.4 }
  },
  {
    id: 'claude-sonnet-5-5',
    label: { de: 'Sonnet', nb: 'Sonnet' },
    price: { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 }
  },
  {
    id: 'claude-haiku-5-5',
    label: { de: 'Haiku', nb: 'Haiku' },
    price: { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 }
  }
] as const

export type AiModelId = (typeof AI_MODELS)[number]['id']

/**
 * What a model id of the app means in an API request: the fast entry is Opus with the request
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
export const AI_TASKS = ['draft', 'details', 'price', 'pictures', 'review'] as const
export type AiTask = (typeof AI_TASKS)[number]
export type AiModels = Record<AiTask, AiModelId>

/**
 * The model per task where ai-models.json has none; must equal that file (Id 37, measured
 * 2026-12-02): Opus where a cheaper model was worse, in fast mode where I wait for the answer,
 * at standard speed where the call runs in the background (the review shows in its button when
 * it is ready).
 */
export const DEFAULT_AI_MODELS: AiModels = {
  draft: 'claude-opus-5-5-fast',
  details: 'claude-opus-5-5',
  price: 'claude-opus-5-5-fast',
  pictures: 'claude-opus-5-5',
  review: 'claude-opus-5-5'
}

function isAiModelId(value: unknown): value is AiModelId {
  return AI_MODELS.some((model) => model.id === value)
}

/** The models from ai-models.json; anything missing or unknown is the task's default. */
export function resolveAiModels(stored: unknown): AiModels {
  const raw = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>
  const pick = (task: AiTask): AiModelId => {
    const value = raw[task]
    return isAiModelId(value) ? value : DEFAULT_AI_MODELS[task]
  }
  return {
    draft: pick('draft'),
    details: pick('details'),
    price: pick('price'),
    pictures: pick('pictures'),
    review: pick('review')
  }
}

/**
 * Short name for the UI in the language of the place (Id 40), e.g. "Opus schnell" or "Opus
 * rask"; an id the app no longer knows is shown as it is.
 */
export function aiModelLabel(id: string, lang: Lang = 'de'): string {
  return AI_MODELS.find((model) => model.id === id)?.label[lang] ?? id
}
