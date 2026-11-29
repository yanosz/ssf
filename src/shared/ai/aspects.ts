import { z } from 'zod'
import { ASPECT_MAX } from '../ebay/addItem'
import { aspectKey, requiredAspectsOf } from '../ebay/aspects'
import type { CategoryAspect, Offer } from '../types'

type Aspect = Offer['aspects'][number]

/**
 * eBay values shown per specific in the prompt. "Marke" alone has over 600 in a software
 * category; the first ones show the style, more only cost tokens. A required specific shows
 * more: eBay sorts alphabetically, and with 60 the AI never saw "Webdesign / HTML-Editoren"
 * among the 79 values of "Produktart" (2026-11-29, Adobe Flash).
 */
export const PROMPT_VALUES_MAX = 60
export const PROMPT_REQUIRED_VALUES_MAX = 150

/** What the model returns: eBay's specifics with a value each. Validated, never trusted blindly. */
export const AspectFillSchema = z.object({
  aspects: z
    .array(z.object({ name: z.string(), value: z.string() }))
    .describe(
      'Die ausgefüllten eBay-Merkmale, Name genau wie in der Liste. Nicht bestimmbare weglassen.'
    )
})

export type AspectFill = z.infer<typeof AspectFillSchema>

export const ASPECTS_SYSTEM_PROMPT = `Du füllst die Artikelmerkmale für ein ebay.de-Angebot einer Privatperson aus. eBay legt für jede Kategorie eigene Merkmale fest. Nur Merkmale mit genau diesen Namen zählen, und ohne die Pflichtmerkmale lehnt eBay das Angebot ab.

Regeln:
- Schreibe jeden Merkmalsnamen genau so wie in der Liste.
- Fülle jedes Pflichtmerkmal, wenn es sich aus den Angaben zum Artikel oder aus allgemeinem Produktwissen bestimmen lässt (etwa die Art einer bekannten Software oder eines bekannten Geräts).
- Empfohlene Merkmale füllst du nur, wenn der Wert bekannt ist.
- Erfinde nichts. Was sich nicht bestimmen lässt, lässt du weg.
- Bei "nur Werte aus der Liste" nimmst du einen der aufgeführten Werte, wörtlich.
- Bei Freitext sind die aufgeführten Werte Beispiele: Nimm einen davon, wenn er passt, sonst einen kurzen eigenen Wert, höchstens ${ASPECT_MAX} Zeichen.
- Wo mehrere Werte erlaubt sind, trennst du sie mit ", ". Sonst genau ein Wert, ohne Komma.
- Antworte auf Deutsch.`

/** The specifics the AI is asked about: required and recommended ones, never the EAN (Id 31). */
function askedAspects(aspects: CategoryAspect[]): CategoryAspect[] {
  return aspects.filter((a) => (a.required || a.recommended) && aspectKey(a.name) !== 'ean')
}

function aspectLine(aspect: CategoryAspect): string {
  const kind = [
    aspect.required ? 'Pflicht' : 'empfohlen',
    ...(aspect.multi ? ['mehrere Werte möglich'] : []),
    aspect.selectionOnly ? 'nur Werte aus der Liste' : 'Freitext'
  ].join('; ')
  if (aspect.values.length === 0) return `- ${aspect.name} (${kind})`
  const max = aspect.required ? PROMPT_REQUIRED_VALUES_MAX : PROMPT_VALUES_MAX
  const shown = aspect.values.slice(0, max).map((v) => `"${v}"`)
  const more = aspect.values.length - shown.length
  const label = aspect.selectionOnly ? 'Werte' : 'z.B.'
  return `- ${aspect.name} (${kind}), ${label}: ${shown.join(', ')}${more > 0 ? ` und ${more} weitere` : ''}`
}

/** What is known about the article and eBay's list for its category. */
export function aspectsUserPrompt(offer: Offer, aspects: CategoryAspect[]): string {
  const facts = [
    `Kategorie: ${offer.ebayCategory?.path ?? offer.categoryPath}`,
    `Artikel: ${offer.identification}`,
    `Titel: ${offer.title}`,
    ...(offer.bullets.some((b) => b.trim())
      ? ['Stichpunkte:', ...offer.bullets.filter((b) => b.trim()).map((b) => `- ${b.trim()}`)]
      : []),
    `Beschreibung: ${offer.description}`,
    ...(offer.aspects.some((a) => a.name.trim() && a.value.trim())
      ? [
          'Bisherige Merkmale:',
          ...offer.aspects
            .filter((a) => a.name.trim() && a.value.trim())
            .map((a) => `- ${a.name.trim()}: ${a.value.trim()}`)
        ]
      : [])
  ]
  return `${facts.join('\n')}\n\nMerkmale, die eBay in dieser Kategorie kennt:\n${askedAspects(
    aspects
  )
    .map(aspectLine)
    .join('\n')}\n\nFülle die Merkmale nach den Regeln aus.`
}

/** Whether there is anything to ask the AI in this category. */
export function hasAskedAspects(aspects: CategoryAspect[]): boolean {
  return askedAspects(aspects).length > 0
}

/**
 * Keeps what fits eBay's list: known names only (spelled as eBay does), no empty values, no EAN
 * (the app sets it from the barcode), listed values only where eBay takes nothing else. A free
 * value matching a listed one takes eBay's spelling.
 */
export function normalizeAspectFill(fill: AspectFill, aspects: CategoryAspect[]): Aspect[] {
  const byKey = new Map(askedAspects(aspects).map((a) => [aspectKey(a.name), a]))
  const result: Aspect[] = []
  for (const entry of fill.aspects) {
    const aspect = byKey.get(aspectKey(entry.name))
    if (!aspect || result.some((r) => r.name === aspect.name)) continue
    const listed = new Map(aspect.values.map((v) => [v.trim().toLowerCase(), v]))
    const parts = (aspect.multi ? entry.value.split(',') : [entry.value])
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => listed.get(part.toLowerCase()) ?? (aspect.selectionOnly ? null : part))
      .filter((part): part is string => part !== null)
    if (parts.length > 0) result.push({ name: aspect.name, value: parts.join(', ') })
  }
  return result
}

/**
 * Merges the AI's values for eBay's specifics into the offer's (Id 5). eBay-named values replace
 * those of the same name; specifics under other names stay, they tell buyers more. The EAN stays
 * exactly as it is. eBay's specifics come first, in eBay's order, then the rest. `filled` holds
 * eBay's names only (normalizeAspectFill).
 */
export function mergeAspects(
  current: Aspect[],
  filled: Aspect[],
  aspects: CategoryAspect[]
): Aspect[] {
  const fillByKey = new Map(
    filled.filter((a) => aspectKey(a.name) !== 'ean').map((a) => [aspectKey(a.name), a])
  )
  const ebayKeys = new Set(aspects.map((a) => aspectKey(a.name)))
  const result: Aspect[] = []
  for (const aspect of aspects) {
    const key = aspectKey(aspect.name)
    const fill = fillByKey.get(key)
    if (fill) result.push(fill)
    else result.push(...current.filter((a) => aspectKey(a.name) === key))
  }
  result.push(...current.filter((a) => !ebayKeys.has(aspectKey(a.name))))
  return result
}

/**
 * The offer with the AI's values for eBay's specifics and the list of required ones. Nothing
 * changes when the category changed while the AI worked: the values belong to the old one.
 */
export function applyAspectFill(
  offer: Offer,
  categoryId: string,
  aspects: CategoryAspect[],
  filled: Aspect[]
): Offer {
  if (offer.ebayCategory?.id !== categoryId) return offer
  return {
    ...offer,
    aspects: mergeAspects(offer.aspects, filled, aspects),
    requiredAspects: requiredAspectsOf(categoryId, aspects)
  }
}
