/**
 * Minimal eBay REST client for the main process (Id 10). Application token (client
 * credentials) only; the user token is in auth.ts. Sandbox or production as env.ts says.
 */
import { ebayApiHost, ebayCredentials } from './env'
import { singleFlight } from '@shared/memo'

const APP_SCOPE = 'https://api.ebay.com/oauth/api_scope'

let appToken: { value: string; expiresAt: number } | undefined

/** One token request at a time: parallel ebayGet calls wait for the same one. */
const requestAppToken = singleFlight(async (): Promise<string> => {
  const { id, secret } = ebayCredentials()
  const response = await fetch(`${ebayApiHost()}/identity/v1/oauth2/token`, {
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
})

async function getAppToken(): Promise<string> {
  if (appToken && appToken.expiresAt > Date.now() + 60_000) return appToken.value
  return requestAppToken()
}

interface EbayErrorBody {
  errors?: { message?: string; longMessage?: string }[]
}

/** GET with the application token. Throws with eBay's message on errors. */
export async function ebayGet<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(`${ebayApiHost()}${path}`)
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
