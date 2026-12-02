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
  // `lastBestOffer` is the choice "Preisvorschlag" from before it meant a fixed price (Id 34).
  // `aiModels` held the clicks on the model radio buttons (Id 33); it is dropped, so the new
  // defaults apply and `models` is what counts (Id 37).
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { lastBestOffer, aiModels, ...raw } = (
    parsed && typeof parsed === 'object' ? parsed : {}
  ) as Partial<AppConfig & { lastBestOffer: boolean; aiModels: unknown }>
  return {
    ...DEFAULT_CONFIG,
    ...(lastBestOffer === true ? { lastFormat: 'fixedPrice' as const } : {}),
    ...raw,
    models: resolveAiModels(raw.models)
  }
}
