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
