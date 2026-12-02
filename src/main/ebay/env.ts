import { missingEbayKeysText } from '@shared/secrets'
import type { EbayAuthStatus } from '@shared/types'

/**
 * Which eBay the app talks to (Id 15): sandbox or production per EBAY_ENV, which the start sets
 * (src/main/env.ts). The app's keys come from the environment (.env in development) or from
 * Einstellungen.
 */
export type EbayEnv = EbayAuthStatus['env']

const HOSTS: Record<EbayEnv, { api: string; auth: string }> = {
  sandbox: { api: 'https://api.sandbox.ebay.com', auth: 'https://auth.sandbox.ebay.com' },
  production: { api: 'https://api.ebay.com', auth: 'https://auth.ebay.com' }
}

export function ebayEnv(): EbayEnv {
  return process.env.EBAY_ENV === 'production' ? 'production' : 'sandbox'
}

/** REST and Trading API host. */
export function ebayApiHost(): string {
  return HOSTS[ebayEnv()].api
}

/** Host of eBay's consent page for the user login. */
export function ebayAuthHost(): string {
  return HOSTS[ebayEnv()].auth
}

function keyPrefix(): 'EBAY_PROD' | 'EBAY_SANDBOX' {
  return ebayEnv() === 'production' ? 'EBAY_PROD' : 'EBAY_SANDBOX'
}

/** The app's keys for the current environment; throws, saying where to enter them, without. */
export function ebayCredentials(): { id: string; secret: string } {
  const prefix = keyPrefix()
  const id = process.env[`${prefix}_CLIENT_ID`]
  const secret = process.env[`${prefix}_CLIENT_SECRET`]
  if (!id || !secret) throw new Error(missingEbayKeysText(prefix))
  return { id, secret }
}

/** The keys plus the RuName, which every call of the user login needs (Id 10). */
export function ebayLoginCredentials(): { id: string; secret: string; ruName: string } {
  const credentials = ebayCredentials()
  const ruName = process.env[`${keyPrefix()}_RUNAME`]
  if (!ruName) throw new Error(missingEbayKeysText(keyPrefix()))
  return { ...credentials, ruName }
}
