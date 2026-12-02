import { DEFAULT_AI_MODELS, resolveAiModels } from './ai/models'
import type { AppConfig } from './types'

export const DEFAULT_CONFIG: AppConfig = {
  pictureFolder: null,
  lastDurationDays: 7,
  lastFormat: 'auction',
  lastShipByDate: null,
  languageToolUrl: null,
  seller: { postalCode: '', city: '' },
  windowBounds: null,
  phoneUploadToken: null,
  models: DEFAULT_AI_MODELS
}

/** The settings from the content of config.json, with defaults for whatever is missing. */
export function configFromFile(parsed: unknown): AppConfig {
  const raw = (parsed && typeof parsed === 'object' ? parsed : {}) as Partial<AppConfig>
  return { ...DEFAULT_CONFIG, ...raw, models: resolveAiModels(raw.models) }
}
