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

interface TradingError {
  code: string
  severity: 'Error' | 'Warning'
  message: string
}

export interface TradingResponse {
  ack: 'Success' | 'Warning' | 'Failure' | 'PartialFailure' | string
  errors: TradingError[]
  /** Convenience: first value of a tag, e.g. ItemID, FullURL, EndTime. */
  get(tagName: string): string | null
  /** What is inside every `<tagName>…</tagName>` of the response, e.g. each shipping option. */
  all(tagName: string): string[]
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
    get: (tagName) => tagValue(xml, tagName),
    all: (tagName) =>
      [...xml.matchAll(new RegExp(`<${tagName}>([\\s\\S]*?)</${tagName}>`, 'g'))].map((m) => m[1])
  }
}

/** First value of a tag in a piece of XML; the tag may carry attributes (`currencyID="EUR"`). */
export function tagValue(xml: string, tagName: string): string | null {
  const match = new RegExp(`<${tagName}(?:\\s[^>]*)?>([^<]*)</${tagName}>`).exec(xml)
  return match ? unescapeXml(match[1]) : null
}

/** The real errors (not warnings) of a response, as one German sentence per line. */
export function errorText(response: TradingResponse): string {
  return response.errors
    .filter((e) => e.severity === 'Error')
    .map((e) => e.message)
    .join('\n')
}
