import type { AppConfig } from './types'

export const DEFAULT_CONFIG: AppConfig = {
  pictureFolder: null,
  lastDurationDays: 7,
  lastFormat: 'auction',
  lastFinnHandover: 'pickup',
  lastShipByDate: null,
  seller: { postalCode: '', city: '' },
  windowBounds: null,
  phoneUploadToken: null
}

/** The settings from the content of config.json, with defaults for whatever is missing. */
export function configFromFile(parsed: unknown): AppConfig {
  const raw = (parsed && typeof parsed === 'object' ? parsed : {}) as Partial<AppConfig>
  return { ...DEFAULT_CONFIG, ...raw }
}
