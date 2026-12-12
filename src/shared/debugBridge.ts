/**
 * Pure rules of the debug bridge (Id 42): what an answer file makes the bridge do, what is
 * blanked out before a request is written to the bridge folder, and how the files are named.
 * The file and wait logic is in src/main/debug/bridge.ts.
 */

export type BridgeKind = 'ai' | 'ebay'

export const REDACTED = '[redacted]'

/** What the bridge does with an answer file: use it, or fail with a message. */
export type AnswerAction = { do: 'use' } | { do: 'fail'; message: string }

/**
 * Decides on an answer: `{"error"}` fails with its text; an answer of the kind's shape (`output`
 * for AI, a numeric `status` for eBay) is used; anything else fails and says why.
 */
export function answerAction(answer: unknown, kind: BridgeKind): AnswerAction {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) {
    return { do: 'fail', message: 'Debug-Bridge: Die Antwort ist kein JSON-Objekt.' }
  }
  const fields = answer as Record<string, unknown>
  if (typeof fields.error === 'string') return { do: 'fail', message: fields.error }
  const usable = kind === 'ai' ? 'output' in fields : typeof fields.status === 'number'
  if (usable) return { do: 'use' }
  const shape = kind === 'ai' ? 'output' : 'status'
  return { do: 'fail', message: `Debug-Bridge: Die Antwort hat weder ${shape} noch error.` }
}

const SECRET_HEADERS = ['authorization', 'x-ebay-api-iaf-token']
// the authorization code only in form bodies: "code" in a JSON error body is an error number
const SECRET_FORM_FIELDS = 'access_token|refresh_token|client_secret|code'
const SECRET_JSON_FIELDS = 'access_token|refresh_token|client_secret'

/** Headers with the tokens and the Basic credentials blanked out. */
export function redactHeaders(headers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [
      name,
      SECRET_HEADERS.includes(name.toLowerCase()) ? REDACTED : value
    ])
  )
}

/**
 * A request body with every token blanked out: form fields (refresh_token=...), JSON fields
 * ("access_token": "...") and the Trading API's eBayAuthToken element.
 */
export function redactBody(text: string): string {
  return text
    .replace(new RegExp(`(^|&)(${SECRET_FORM_FIELDS})=[^&]*`, 'g'), `$1$2=${REDACTED}`)
    .replace(new RegExp(`("(?:${SECRET_JSON_FIELDS})"\\s*:\\s*)"[^"]*"`, 'g'), `$1"${REDACTED}"`)
    .replace(/(<eBayAuthToken>)[^<]*(<\/eBayAuthToken>)/g, `$1${REDACTED}$2`)
}

/** "0007-ebay-buy-browse-v1-item_summary-search": the zero-padded number sorts with ls. */
export function bridgeName(seq: number, kind: BridgeKind, what: string): string {
  const slug = what
    .replace(/[^A-Za-z0-9_]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
  return `${String(seq).padStart(4, '0')}-${kind}-${slug || 'call'}`
}
