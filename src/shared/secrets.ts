import type { EbayAuthStatus, SecretsStatus } from './types'

export type SecretName = keyof SecretsStatus

/** Keys the app cannot work without: Anthropic plus the eBay keyset of the active environment. */
export function requiredKeys(env: EbayAuthStatus['env']): SecretName[] {
  const prefix = env === 'production' ? 'EBAY_PROD' : 'EBAY_SANDBOX'
  return [
    'ANTHROPIC_API_KEY',
    `${prefix}_CLIENT_ID`,
    `${prefix}_CLIENT_SECRET`,
    `${prefix}_RUNAME`
  ] as SecretName[]
}

/** The required keys that are not set yet; Einstellungen asks for these (Id 15). */
export function missingKeys(status: SecretsStatus, env: EbayAuthStatus['env']): SecretName[] {
  return requiredKeys(env).filter((key) => status[key] === 'missing')
}

/** Error text when an eBay call is made without the keys of the active environment. */
export function missingEbayKeysText(prefix: 'EBAY_PROD' | 'EBAY_SANDBOX'): string {
  return prefix === 'EBAY_PROD'
    ? 'Die eBay-Schlüssel fehlen noch. Bitte unter Einstellungen > Schlüssel eintragen.'
    : 'Die eBay-Sandbox-Schlüssel fehlen noch (EBAY_SANDBOX_… in der Datei .env, siehe Einstellungen > Schlüssel).'
}
