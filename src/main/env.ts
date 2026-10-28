import { app } from 'electron'
import { readFileSync } from 'fs'
import { join } from 'path'

/**
 * Loads KEY=value lines from the project's .env into process.env (dev convenience).
 * Variables already set in the environment win. Values are never logged.
 */
export function loadDotEnv(): void {
  let text: string
  try {
    text = readFileSync(join(app.getAppPath(), '.env'), 'utf8')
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
