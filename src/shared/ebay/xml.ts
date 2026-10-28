/** Minimal XML helpers for the Trading API (Id 10): building requests, reading responses. */

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** `<name>value</name>`, value escaped; empty string for null/undefined. */
export function tag(name: string, value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return ''
  return `<${name}>${escapeXml(String(value))}</${name}>`
}

export interface TradingError {
  code: string
  severity: 'Error' | 'Warning'
  message: string
}

export interface TradingResponse {
  ack: 'Success' | 'Warning' | 'Failure' | 'PartialFailure' | string
  errors: TradingError[]
  /** Convenience: first value of a tag, e.g. ItemID, FullURL, EndTime. */
  get(tagName: string): string | null
}

function unescapeXml(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

/** Reads Ack, Errors and single tags out of a Trading API response without an XML library. */
export function parseTradingResponse(xml: string): TradingResponse {
  const ack = /<Ack>([^<]*)<\/Ack>/.exec(xml)?.[1] ?? 'Failure'
  const errors: TradingError[] = []
  for (const block of xml.matchAll(/<Errors>([\s\S]*?)<\/Errors>/g)) {
    const b = block[1]
    const message =
      /<LongMessage>([^<]*)<\/LongMessage>/.exec(b)?.[1] ??
      /<ShortMessage>([^<]*)<\/ShortMessage>/.exec(b)?.[1] ??
      ''
    errors.push({
      code: /<ErrorCode>([^<]*)<\/ErrorCode>/.exec(b)?.[1] ?? '',
      severity: /<SeverityCode>Warning<\/SeverityCode>/.test(b) ? 'Warning' : 'Error',
      message: unescapeXml(message)
    })
  }
  return {
    ack,
    errors,
    get: (tagName) => {
      const match = new RegExp(`<${tagName}>([^<]*)</${tagName}>`).exec(xml)
      return match ? unescapeXml(match[1]) : null
    }
  }
}

/** The real errors (not warnings) of a response, as one German sentence per line. */
export function errorText(response: TradingResponse): string {
  return response.errors
    .filter((e) => e.severity === 'Error')
    .map((e) => e.message)
    .join('\n')
}
