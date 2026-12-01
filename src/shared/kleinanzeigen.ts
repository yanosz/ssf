import { fitTitle } from './ai/draft'
import { PRIVATE_SALE_LINE, SCOPE_LINE, placeCondition } from './listingText'
import type { Offer } from './types'

/** Limits of Kleinanzeigen's form "Anzeige aufgeben" (seen 2026-11-29, Id 32). */
export const KA_TITLE_MAX = 65
export const KA_DESCRIPTION_MAX = 4000
export const KA_PICTURES_MAX = 20
export const KA_PICKUP_LINE = 'Nur Abholung.'
export const KA_POST_URL = 'https://www.kleinanzeigen.de/p-anzeige-aufgeben-schritt2.html'

/** The values of the form's condition dialog: Neu, Sehr Gut, Gut, In Ordnung. */
export type KleinanzeigenCondition = 'new' | 'like_new' | 'ok' | 'alright'

/** What the app types into the form. The category is Kleinanzeigen's own suggestion. */
export interface KleinanzeigenAd {
  title: string
  /** Plain text; the form takes no HTML. */
  description: string
  /** Whole euros, offered as "VB"; null = I type the price myself. */
  priceEur: number | null
  /** null = the app leaves the condition alone (e.g. a defective item: no such choice). */
  condition: KleinanzeigenCondition | null
}

/**
 * eBay's condition ids on Kleinanzeigen's four steps. Plain "Gebraucht" (3000) says nothing
 * about how good, so it becomes the middle "Gut"; my condition text is in the description.
 */
export function kleinanzeigenCondition(conditionId: string | null): KleinanzeigenCondition | null {
  const id = Number(conditionId)
  if (!conditionId || !Number.isFinite(id)) return null
  if (id < 2000) return 'new'
  if (id < 3000 || id === 4000) return 'like_new'
  if (id === 3000 || id === 5000) return 'ok'
  if (id === 6000) return 'alright'
  return null
}

/**
 * The price for Kleinanzeigen: what the thing is worth according to the price proposal, else my
 * Sofort-Kaufen price (of the auction or the fixed-price listing). Never the auction's start
 * price or the minimum for Preisvorschläge, which are set low on purpose.
 */
export function kleinanzeigenPrice(
  offer: Pick<Offer, 'priceProposal' | 'buyNowPriceEur'>
): number | null {
  const price = offer.priceProposal?.marketValueEur ?? offer.buyNowPriceEur
  return price !== null && price !== undefined && price >= 1 ? Math.round(price) : null
}

/** An offer as an ad on Kleinanzeigen: shorter title, plain text, a price, pickup only. */
export function kleinanzeigenAd(
  offer: Pick<
    Offer,
    | 'title'
    | 'bullets'
    | 'description'
    | 'conditionText'
    | 'conditionId'
    | 'priceProposal'
    | 'buyNowPriceEur'
  >
): KleinanzeigenAd {
  const { bullets, paragraph } = placeCondition(offer)
  const parts = [
    offer.description.trim(),
    bullets.map((b) => `• ${b}`).join('\n'),
    paragraph ?? '',
    `${SCOPE_LINE}\n${KA_PICKUP_LINE}\n${PRIVATE_SALE_LINE}`
  ].filter(Boolean)
  return {
    title: fitTitle(offer.title, KA_TITLE_MAX),
    description: parts.join('\n\n').slice(0, KA_DESCRIPTION_MAX),
    priceEur: kleinanzeigenPrice(offer),
    condition: kleinanzeigenCondition(offer.conditionId)
  }
}

/** What keeps an offer from going to Kleinanzeigen; far less than eBay needs. */
export function kleinanzeigenProblems(offer: Pick<Offer, 'title' | 'pictureIds'>): string[] {
  const problems: string[] = []
  if (!offer.title.trim()) problems.push('Kein Titel.')
  if (offer.pictureIds.length === 0) problems.push('Keine Bilder.')
  return problems
}

/** The ad number from the address of Kleinanzeigen's page "Anzeige ist online", else null. */
export function publishedAdId(url: string): string | null {
  if (!/^https:\/\/www\.kleinanzeigen\.de\/p-anzeige-aufgeben-bestaetigung\.html\?/.test(url)) {
    return null
  }
  return /[?&]adId=(\d+)/.exec(url)?.[1] ?? null
}

export function kleinanzeigenAdUrl(adId: string): string {
  return `https://www.kleinanzeigen.de/s-anzeige/${adId}`
}
