import type { Lang } from './lang'
import { listingShipping, type ShippingFields } from './shipping/dhl'
import type { Offer } from './types'

/** Exact wording decided on 2026-11-29 (Id 11); returns stay excluded by the return policy. */
export const PRIVATE_SALE_LINE =
  'Der Artikel wird privat ohne Garantie oder Gewährleistung verkauft.'
export const SCOPE_LINE = 'Lieferumfang wie abgebildet.'

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function paragraphs(text: string): string {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('\n')
}

/** The word that heads the condition bullet point, per language, and how to recognise it. */
const CONDITION_LABEL: Record<Lang, string> = { de: 'Zustand', nb: 'Tilstand' }
const CONDITION_BULLET: Record<Lang, RegExp> = { de: /^zustand\s*:/i, nb: /^tilstand\s*:/i }

/**
 * The condition is said once (Id 6). The draft often has a bullet point "Zustand: …" of its
 * own; with my condition text the listing said it twice. Now my text, verbatim, takes the place
 * of that bullet point and there is no extra paragraph. Without such a bullet point my text
 * stays a paragraph of its own, and without my text the bullet points are left alone. A
 * Norwegian ad (finn.no, Id 40) says "Tilstand: …" instead.
 */
export function placeCondition(
  offer: Pick<Offer, 'bullets' | 'conditionText'>,
  lang: Lang = 'de'
): {
  bullets: string[]
  paragraph: string | null
} {
  const isConditionBullet = (b: string): boolean => CONDITION_BULLET[lang].test(b)
  const bullets = offer.bullets.map((b) => b.trim()).filter(Boolean)
  const mine = offer.conditionText.trim()
  if (!mine) return { bullets, paragraph: null }
  const line = `${CONDITION_LABEL[lang]}: ${mine}`
  const at = bullets.findIndex(isConditionBullet)
  if (at < 0) return { bullets, paragraph: line }
  return {
    bullets: bullets.flatMap((b, i) => (i === at ? [line] : isConditionBullet(b) ? [] : [b])),
    paragraph: null
  }
}

/**
 * The listing description eBay gets (Ids 5, 6, 8, 11): the short text that says what it is, the
 * bullet points with all details, my condition text verbatim (defects are never hidden), then
 * the fixed lines: scope, how the parcel goes (when the shipping options call for it), private
 * sale. The private-sale line is always the last one.
 */
export function composeDescription(
  offer: Pick<Offer, 'bullets' | 'description' | 'conditionText'> & ShippingFields
): string {
  const parts: string[] = []
  if (offer.description.trim()) parts.push(paragraphs(offer.description))
  const { bullets, paragraph } = placeCondition(offer)
  if (bullets.length > 0) {
    const items = bullets.map((b) => `<li>${escapeHtml(b).replace(/\n/g, '<br>')}</li>`)
    parts.push(`<ul>\n${items.join('\n')}\n</ul>`)
  }
  if (paragraph) parts.push(paragraphs(paragraph))
  parts.push(`<p>${SCOPE_LINE}</p>`)
  const { descriptionLine } = listingShipping(offer)
  if (descriptionLine) parts.push(`<p>${escapeHtml(descriptionLine)}</p>`)
  parts.push(`<p>${PRIVATE_SALE_LINE}</p>`)
  return parts.join('\n')
}
