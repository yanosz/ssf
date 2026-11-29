import { BrowserWindow, app, safeStorage, shell } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import { codeFromRedirect, pastedRedirectProblem } from '@shared/ebay/authCode'
import { missingEbayKeysText } from '@shared/secrets'
import { plainChromeUserAgent } from '@shared/userAgent'
import type { EbayAuthStatus } from '@shared/types'
import { tradingEnv } from './trading'
import { writeFileAtomic } from '../atomicWrite'

/**
 * eBay user login (Id 10): OAuth authorization code flow in an Electron login window; the code
 * is read from the redirect to eBay's default accept page. The refresh token (18 months) is
 * stored encrypted with Electron's safeStorage (macOS keychain backed). In development the
 * tokens from .env.tokens (docs/spikes/ebay-auth.sh) are used as a fallback.
 */
const HOSTS = {
  sandbox: { api: 'https://api.sandbox.ebay.com', auth: 'https://auth.sandbox.ebay.com' },
  production: { api: 'https://api.ebay.com', auth: 'https://auth.ebay.com' }
}
const SCOPES = [
  'https://api.ebay.com/oauth/api_scope',
  'https://api.ebay.com/oauth/api_scope/sell.inventory',
  'https://api.ebay.com/oauth/api_scope/sell.account'
].join(' ')

interface StoredTokens {
  env: 'sandbox' | 'production'
  refreshToken: string
  refreshExpiresAt: string
}

let accessToken: { value: string; expiresAt: number } | undefined

function credentials(): { id: string; secret: string; ruName: string } {
  const prefix = tradingEnv() === 'production' ? 'EBAY_PROD' : 'EBAY_SANDBOX'
  const id = process.env[`${prefix}_CLIENT_ID`]
  const secret = process.env[`${prefix}_CLIENT_SECRET`]
  const ruName = process.env[`${prefix}_RUNAME`]
  if (!id || !secret || !ruName) throw new Error(missingEbayKeysText(prefix))
  return { id, secret, ruName }
}

function tokenFile(): string {
  return join(app.getPath('userData'), `ebay-tokens-${tradingEnv()}.bin`)
}

async function readStored(): Promise<StoredTokens | null> {
  try {
    const encrypted = await fs.readFile(tokenFile())
    const json = safeStorage.isEncryptionAvailable()
      ? safeStorage.decryptString(encrypted)
      : encrypted.toString('utf8')
    return JSON.parse(json) as StoredTokens
  } catch {
    const envToken = tradingEnv() === 'sandbox' ? process.env.EBAY_SANDBOX_REFRESH_TOKEN : undefined
    return envToken ? { env: 'sandbox', refreshToken: envToken, refreshExpiresAt: '' } : null
  }
}

async function writeStored(tokens: StoredTokens): Promise<void> {
  const json = JSON.stringify(tokens)
  const data = safeStorage.isEncryptionAvailable()
    ? safeStorage.encryptString(json)
    : Buffer.from(json, 'utf8')
  await fs.mkdir(app.getPath('userData'), { recursive: true })
  await writeFileAtomic(tokenFile(), data)
}

async function tokenRequest(body: Record<string, string>): Promise<{
  access_token: string
  expires_in: number
  refresh_token?: string
  refresh_token_expires_in?: number
}> {
  const { id, secret } = credentials()
  const response = await fetch(`${HOSTS[tradingEnv()].api}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams(body)
  })
  if (!response.ok) throw new Error(`eBay Login: HTTP ${response.status}`)
  return (await response.json()) as never
}

/** A valid user access token, refreshed when needed. Throws when not logged in. */
export async function userAccessToken(): Promise<string> {
  if (accessToken && accessToken.expiresAt > Date.now() + 60_000) return accessToken.value
  const stored = await readStored()
  if (!stored) throw new Error('Nicht bei eBay angemeldet (Einstellungen).')
  const data = await tokenRequest({
    grant_type: 'refresh_token',
    refresh_token: stored.refreshToken,
    scope: SCOPES
  })
  accessToken = { value: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 }
  return accessToken.value
}

export async function authStatus(): Promise<EbayAuthStatus> {
  const stored = await readStored()
  return {
    env: tradingEnv(),
    loggedIn: stored !== null,
    refreshExpiresAt: stored?.refreshExpiresAt ?? null
  }
}

export async function logout(): Promise<void> {
  accessToken = undefined
  await fs.rm(tokenFile(), { force: true })
}

/** eBay's consent page for this app, on ebay.de. */
function consentUrl(): { url: string; ruName: string } {
  const { id, ruName } = credentials()
  const url =
    `${HOSTS[tradingEnv()].auth}/oauth2/authorize?client_id=${encodeURIComponent(id)}` +
    `&response_type=code&redirect_uri=${encodeURIComponent(ruName)}&scope=${encodeURIComponent(SCOPES)}` +
    // Without a locale eBay sends everybody to signin.ebay.com, the US site, in English; with it
    // the sign-in and consent pages are ebay.de's (checked with curl, 2026-11-29).
    '&locale=de-DE'
  return { url, ruName }
}

/** Exchanges the authorization code (valid 5 minutes) for tokens and stores the refresh token. */
async function completeLogin(code: string, ruName: string): Promise<EbayAuthStatus> {
  const data = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: ruName })
  if (!data.refresh_token) throw new Error('eBay hat kein Refresh-Token geliefert.')
  await writeStored({
    env: tradingEnv(),
    refreshToken: data.refresh_token,
    refreshExpiresAt: new Date(
      Date.now() + (data.refresh_token_expires_in ?? 0) * 1000
    ).toISOString()
  })
  accessToken = { value: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 }
  return authStatus()
}

/**
 * Opens eBay's consent page in a login window. When eBay redirects to its accept page with
 * `code=...`, the code is exchanged and the window closes. Resolves with the new status.
 */
export async function login(): Promise<EbayAuthStatus> {
  const { url, ruName } = consentUrl()
  const win = new BrowserWindow({
    width: 800,
    height: 760,
    title: 'Bei eBay anmelden',
    autoHideMenuBar: true,
    webPreferences: { partition: 'persist:ebay-login', sandbox: true }
  })
  // Sign in as a plain Chrome: the default user agent names Electron and this app, which sign-in
  // pages tend to treat as an embedded browser.
  win.webContents.setUserAgent(plainChromeUserAgent(win.webContents.getUserAgent()))
  const code = await new Promise<string | null>((resolve) => {
    const check = (_event: unknown, target: string): void => {
      const found = codeFromRedirect(target)
      if (found) {
        resolve(found)
        win.close()
      }
    }
    win.webContents.on('will-redirect', check)
    win.webContents.on('did-navigate', check)
    win.on('closed', () => resolve(null))
    win.loadURL(url)
  })
  if (!code) throw new Error('Anmeldung abgebrochen.')
  return completeLogin(code, ruName)
}

/**
 * Login in the system browser, for passkeys and password managers: the embedded login window
 * has neither (Electron offers no platform authenticator and no browser extensions). eBay ends
 * on its own confirmation page, whose address carries the code; SSF cannot read another
 * program's address bar, so I paste that address into Einstellungen (finishBrowserLogin).
 */
export async function loginInBrowser(): Promise<void> {
  await shell.openExternal(consentUrl().url)
}

/** Completes the browser login from the pasted address of eBay's confirmation page. */
export async function finishBrowserLogin(pasted: string): Promise<EbayAuthStatus> {
  const code = codeFromRedirect(pasted)
  if (!code) throw new Error(pastedRedirectProblem(pasted))
  return completeLogin(code, credentials().ruName)
}
