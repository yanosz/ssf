/**
 * Minimal eBay REST client for the main process (Id 10). Application token (client
 * credentials) only; user-token calls come with the listing module. Sandbox or production
 * per EBAY_ENV; credentials from the environment (.env in development).
 */
import { missingEbayKeysText } from '@shared/secrets'

const HOSTS = { sandbox: 'https://api.sandbox.ebay.com', production: 'https://api.ebay.com' }
const APP_SCOPE = 'https://api.ebay.com/oauth/api_scope'

type Env = keyof typeof HOSTS

function env(): Env {
  return process.env.EBAY_ENV === 'production' ? 'production' : 'sandbox'
}

function credentials(): { id: string; secret: string } {
  const prefix = env() === 'production' ? 'EBAY_PROD' : 'EBAY_SANDBOX'
  const id = process.env[`${prefix}_CLIENT_ID`]
  const secret = process.env[`${prefix}_CLIENT_SECRET`]
  if (!id || !secret) {
    throw new Error(missingEbayKeysText(prefix))
  }
  return { id, secret }
}

let appToken: { value: string; expiresAt: number } | undefined

async function getAppToken(): Promise<string> {
  if (appToken && appToken.expiresAt > Date.now() + 60_000) return appToken.value
  const { id, secret } = credentials()
  const response = await fetch(`${HOSTS[env()]}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: APP_SCOPE })
  })
  if (!response.ok) throw new Error(`eBay Token: HTTP ${response.status}`)
  const data = (await response.json()) as { access_token: string; expires_in: number }
  appToken = { value: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 }
  return appToken.value
}

interface EbayErrorBody {
  errors?: { message?: string; longMessage?: string }[]
}

/** GET with the application token. Throws with eBay's message on errors. */
export async function ebayGet<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(`${HOSTS[env()]}${path}`)
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${await getAppToken()}`,
      'X-EBAY-C-MARKETPLACE-ID': 'EBAY_DE',
      'Accept-Language': 'de-DE'
    }
  })
  if (!response.ok) {
    let message = `HTTP ${response.status}`
    try {
      const body = (await response.json()) as EbayErrorBody
      message = body.errors?.[0]?.longMessage ?? body.errors?.[0]?.message ?? message
    } catch {
      // no JSON body
    }
    throw new Error(`eBay: ${message}`)
  }
  // eBay answers 204 with an empty body when a search has no results.
  const text = await response.text()
  return (text ? JSON.parse(text) : {}) as T
}
