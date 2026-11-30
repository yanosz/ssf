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

const CONDITION_BULLET = /^zustand\s*:/i

/**
 * The condition is said once (Id 6). The draft often has a bullet point "Zustand: …" of its
 * own; with my condition text the listing said it twice. Now my text, verbatim, takes the place
 * of that bullet point and there is no extra paragraph. Without such a bullet point my text
 * stays a paragraph of its own, and without my text the bullet points are left alone.
 */
export function placeCondition(offer: Pick<Offer, 'bullets' | 'conditionText'>): {
  bullets: string[]
  paragraph: string | null
} {
  const bullets = offer.bullets.map((b) => b.trim()).filter(Boolean)
  const mine = offer.conditionText.trim()
  if (!mine) return { bullets, paragraph: null }
  const line = `Zustand: ${mine}`
  const at = bullets.findIndex((b) => CONDITION_BULLET.test(b))
  if (at < 0) return { bullets, paragraph: line }
  return {
    bullets: bullets.flatMap((b, i) => (i === at ? [line] : CONDITION_BULLET.test(b) ? [] : [b])),
    paragraph: null
  }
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
  const { bullets, paragraph } = placeCondition(offer)
  if (bullets.length > 0) {
    const items = bullets.map((b) => `<li>${escapeHtml(b).replace(/\n/g, '<br>')}</li>`)
    parts.push(`<ul>\n${items.join('\n')}\n</ul>`)
  }
  if (paragraph) parts.push(paragraphs(paragraph))
  parts.push(`<p>${SCOPE_LINE}</p>`)
  parts.push(`<p>${PRIVATE_SALE_LINE}</p>`)
  return parts.join('\n')
}
