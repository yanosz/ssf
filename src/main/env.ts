import { app } from 'electron'
import { readFileSync } from 'fs'
import { join } from 'path'

/**
 * Loads KEY=value lines from the project's .env into process.env (dev convenience).
 * Variables already set in the environment win. Values are never logged.
 */
export function loadDotEnv(): void {
  // .env.tokens holds the eBay user tokens written by docs/spikes/ebay-auth.sh (dev only).
  for (const name of ['.env', '.env.tokens']) loadFile(join(app.getAppPath(), name))
}

/**
 * eBay environment when EBAY_ENV is not set: the packaged app sells for real, development stays on
 * the sandbox (Id 15). Call after .env and the stored secrets are loaded; an explicit EBAY_ENV wins.
 */
export function applyDefaultEbayEnv(): void {
  if (!process.env.EBAY_ENV) process.env.EBAY_ENV = app.isPackaged ? 'production' : 'sandbox'
}

function loadFile(file: string): void {
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return
  }
  for (const line of text.split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line)
    if (!match || line.trim().startsWith('#')) continue
    const [, key, value] = match
    if (!(key in process.env)) process.env[key] = value.replace(/^["']|["']$/g, '')
  }
}
