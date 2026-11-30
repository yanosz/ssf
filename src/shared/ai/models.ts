/**
 * The models the app can use and which one does what (docs/reqs.txt Id 33). Opus is the
 * default everywhere; the others are there to try out what a cheaper model costs in quality.
 * Prices: Anthropic list prices in USD per million tokens, read 2026-11-30.
 */
export const AI_MODELS = [
  {
    id: 'claude-opus-5-5',
    label: 'Opus',
    note: '',
    price: { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 }
  },
  {
    id: 'claude-sonnet-5-5',
    label: 'Sonnet',
    note: 'halber Preis',
    price: { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 }
  },
  {
    id: 'claude-haiku-5-5',
    label: 'Haiku',
    note: '1/40 des Preises',
    price: { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 }
  }
] as const

export type AiModelId = (typeof AI_MODELS)[number]['id']
export const DEFAULT_AI_MODEL: AiModelId = 'claude-opus-5-5'

/**
 * What the AI does, one choice per wizard step: the draft in Artikel, eBay's category and item
 * specifics in Kategorie & Merkmale (also when they run by themselves after a draft round), the
 * price proposal in Preis, the set of pictures in the Zusammenfassung.
 */
export const AI_TASKS = ['draft', 'details', 'price', 'pictures'] as const
export type AiTask = (typeof AI_TASKS)[number]
export type AiModels = Record<AiTask, AiModelId>

export function isAiModelId(value: unknown): value is AiModelId {
  return AI_MODELS.some((model) => model.id === value)
}

export function isAiTask(value: unknown): value is AiTask {
  return AI_TASKS.some((task) => task === value)
}

/** The stored choice per task; anything missing or unknown (an older config) is the default. */
export function resolveAiModels(stored: unknown): AiModels {
  const raw = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>
  const pick = (task: AiTask): AiModelId =>
    isAiModelId(raw[task]) ? (raw[task] as AiModelId) : DEFAULT_AI_MODEL
  return {
    draft: pick('draft'),
    details: pick('details'),
    price: pick('price'),
    pictures: pick('pictures')
  }
}

export const DEFAULT_AI_MODELS: AiModels = resolveAiModels(null)

/** Short name for the UI, e.g. "Haiku"; an id the app no longer knows is shown as it is. */
export function aiModelLabel(id: string): string {
  return AI_MODELS.find((model) => model.id === id)?.label ?? id
}
