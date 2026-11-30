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

/**
 * The listing description eBay gets (Ids 5, 6, 11): the short text that says what it is, the
 * bullet points with all details, my condition text verbatim (defects are never hidden), then
 * the two fixed lines. The private-sale line is always the last one.
 */
export function composeDescription(
  offer: Pick<Offer, 'bullets' | 'description' | 'conditionText'>
): string {
  const parts: string[] = []
  if (offer.description.trim()) parts.push(paragraphs(offer.description))
  const bullets = offer.bullets.map((b) => b.trim()).filter(Boolean)
  if (bullets.length > 0) {
    parts.push(`<ul>\n${bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('\n')}\n</ul>`)
  }
  if (offer.conditionText.trim()) parts.push(paragraphs(`Zustand: ${offer.conditionText.trim()}`))
  parts.push(`<p>${SCOPE_LINE}</p>`)
  parts.push(`<p>${PRIVATE_SALE_LINE}</p>`)
  return parts.join('\n')
}
