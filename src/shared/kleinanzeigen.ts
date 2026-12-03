import { fitTitle } from './ai/draft'
import { PRIVATE_SALE_LINE, SCOPE_LINE, placeCondition } from './listingText'
import type { ConditionOption, Offer } from './types'

/** Limits of Kleinanzeigen's form "Anzeige aufgeben" (seen 2026-11-29, Id 32). */
export const KA_TITLE_MAX = 65
const KA_DESCRIPTION_MAX = 4000
export const KA_PICTURES_MAX = 20
const KA_PICKUP_LINE = 'Nur Abholung.'
export const KA_POST_URL = 'https://www.kleinanzeigen.de/p-anzeige-aufgeben-schritt2.html'

/** The values of the form's condition dialog: Neu, Sehr Gut, Gut, In Ordnung. */
type KleinanzeigenCondition = 'new' | 'like_new' | 'ok' | 'alright'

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
 * What Zustand offers in an offer made for Kleinanzeigen (Id 39): the four steps of their form,
 * under the eBay condition ids `kleinanzeigenCondition` maps back onto them. There is no eBay
 * category to ask for a list. A defect goes into my condition text.
 */
export const KA_CONDITIONS: ConditionOption[] = [
  { id: '1000', name: 'Neu' },
  { id: '4000', name: 'Sehr gut' },
  { id: '5000', name: 'Gut' },
  { id: '6000', name: 'In Ordnung' }
]
export const KA_DEFAULT_CONDITION = '5000'

/** A price in whole euros as the form takes it; null below one euro. */
export function wholeEuros(price: number | null | undefined): number | null {
  return price !== null && price !== undefined && price >= 1 ? Math.round(price) : null
}

/**
 * The price for Kleinanzeigen. An offer made for Kleinanzeigen (Id 39): the price in its Preis
 * step, which the price proposal fills with the market value. An eBay offer: what the thing is
 * worth according to the price proposal, else my Sofort-Kaufen price (of the auction or the
 * fixed-price listing); never the auction's start price or the minimum for Preisvorschläge,
 * which are set low on purpose.
 */
export function kleinanzeigenPrice(
  offer: Pick<Offer, 'priceProposal' | 'buyNowPriceEur'> & Partial<Pick<Offer, 'platform'>>
): number | null {
  if (offer.platform === 'kleinanzeigen') return wholeEuros(offer.buyNowPriceEur)
  return wholeEuros(offer.priceProposal?.marketValueEur ?? offer.buyNowPriceEur)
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
  > &
    Partial<Pick<Offer, 'platform'>>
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
