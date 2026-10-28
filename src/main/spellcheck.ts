import { parseLanguageToolResponse, type SpellMatch } from '@shared/spellcheck'
import { loadConfig } from './config'

/**
 * Spellcheck via a self-hosted LanguageTool server (Id 27). Plain HTTPS with normal certificate
 * verification; the server must be reachable under the name on its certificate.
 */
async function check(baseUrl: string, text: string): Promise<string> {
  const url = `${baseUrl.replace(/\/+$/, '')}/v2/check`
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({ language: 'de-DE', text, level: 'default' }),
    signal: AbortSignal.timeout(8000)
  })
  if (!response.ok) throw new Error(`LanguageTool: HTTP ${response.status}`)
  return response.text()
}

/** Findings for a text, or [] when no server is configured. Errors are thrown with a message. */
export async function spellcheck(text: string): Promise<SpellMatch[]> {
  const { languageToolUrl } = await loadConfig()
  if (!languageToolUrl || !text.trim()) return []
  return parseLanguageToolResponse(JSON.parse(await check(languageToolUrl, text)), text)
}

/** Checks that a server answers; returns its name and version. */
export async function testLanguageTool(url: string): Promise<string> {
  const data = JSON.parse(await check(url, 'Tset')) as {
    software?: { name?: string; version?: string }
  }
  return `${data.software?.name ?? 'LanguageTool'} ${data.software?.version ?? ''}`.trim()
}
