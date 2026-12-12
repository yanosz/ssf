import { DEFAULT_AI_MODEL, resolveAiModel, type AiProvider } from './ai/models'
import type { AiCostTotals, AppConfig } from './types'

export const DEFAULT_CONFIG: AppConfig = {
  pictureFolder: null,
  lastDurationDays: 7,
  lastFormat: 'auction',
  lastFinnHandover: 'pickup',
  lastShipByDate: null,
  seller: { postalCode: '', city: '' },
  windowBounds: null,
  phoneUploadToken: null,
  aiModel: DEFAULT_AI_MODEL,
  aiCostTotals: null
}

function amount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
}

/** The stored cost counter (Id 23); null when there is none or it has no start date. */
function costTotalsFromFile(stored: unknown): AiCostTotals | null {
  if (!stored || typeof stored !== 'object') return null
  const raw = stored as Record<string, unknown>
  if (typeof raw.since !== 'string') return null
  return { anthropic: amount(raw.anthropic), openai: amount(raw.openai), since: raw.since }
}

/**
 * The settings from the content of config.json, with defaults for whatever is missing. The
 * `models` key of older versions (a model per task, before ai-models.json) is dropped, so the
 * next write removes it; the model is `aiModel` now (Id 37).
 */
export function configFromFile(parsed: unknown): AppConfig {
  const raw = (parsed && typeof parsed === 'object' ? parsed : {}) as Partial<AppConfig>
  const config = {
    ...DEFAULT_CONFIG,
    ...raw,
    aiModel: resolveAiModel(raw.aiModel),
    aiCostTotals: costTotalsFromFile(raw.aiCostTotals)
  }
  delete (config as { models?: unknown }).models
  return config
}

/** The cost counter after one more AI call (Id 23); the first call counted sets the start. */
export function addToCostTotals(
  totals: AiCostTotals | null,
  provider: AiProvider,
  usd: number,
  now: string
): AiCostTotals {
  const base = totals ?? { anthropic: 0, openai: 0, since: now }
  return { ...base, [provider]: base[provider] + usd }
}
