/** LanguageTool findings (Id 27), reduced to what the fields need. */
export interface SpellMatch {
  offset: number
  length: number
  message: string
  /** The flagged text itself, for display. */
  text: string
  replacements: string[]
}

interface LanguageToolResponse {
  matches?: {
    offset: number
    length: number
    message: string
    shortMessage?: string
    replacements?: { value: string }[]
  }[]
}

/** Turns LanguageTool's /v2/check JSON into SpellMatch[] (max 5 replacements each). */
export function parseLanguageToolResponse(data: LanguageToolResponse, text: string): SpellMatch[] {
  return (data.matches ?? []).map((m) => ({
    offset: m.offset,
    length: m.length,
    message: m.shortMessage || m.message,
    text: text.slice(m.offset, m.offset + m.length),
    replacements: (m.replacements ?? []).map((r) => r.value).slice(0, 5)
  }))
}

/** Replaces one match in the text; offsets of other matches shift, so re-check afterwards. */
export function applyReplacement(text: string, match: SpellMatch, replacement: string): string {
  return text.slice(0, match.offset) + replacement + text.slice(match.offset + match.length)
}
