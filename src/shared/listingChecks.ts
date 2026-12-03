import { missingRequiredAspects } from './ebay/aspects'
import { EBAY_MAX_PICTURES, wantedEbayPictures } from './pictureVariant'
import { addDays, parseIsoDate, shipByPassed } from './shipping/handling'
import type { Offer, OfferStatus } from './types'

/** eBay allows scheduling at most 21 days ahead (Id 9); the app always uses the maximum. */
const SCHEDULE_DAYS_AHEAD = 21

export function scheduledStart(now: Date): Date {
  return addDays(now, SCHEDULE_DAYS_AHEAD)
}

/**
 * Nothing of the offer is on eBay or planned there (Id 9): never created, discarded while it was
 * planned, ended without a sale, or deleted on ebay.de. Only then can a listing be created, also
 * again.
 */
export function canBeListed(status: OfferStatus): boolean {
  return status === 'draft' || status === 'discarded' || status === 'ended' || status === 'deleted'
}

/** A ship-by day that has passed, in plain German; null = fine (Id 26). */
export function shipByProblem(offer: Pick<Offer, 'shipByDate'>, now: Date): string | null {
  if (!offer.shipByDate || !shipByPassed(offer.shipByDate, now)) return null
  const day = parseIsoDate(offer.shipByDate).toLocaleDateString('de-DE')
  return `Der Versandtag (${day}) ist vorbei. Bitte im Schritt Versand einen neuen Tag wählen.`
}

/** eBay's rule: Sofort-Kaufen at least 30 % above the auction start price. */
export function minBuyNow(startPriceEur: number): number {
  return Math.ceil(startPriceEur * 1.3)
}

type Prices = Pick<Offer, 'format' | 'startPriceEur' | 'buyNowPriceEur'>

/**
 * The price a listing cannot do without (Id 34): the start price of an auction, the price of a
 * fixed-price listing. null while it is missing or not above zero.
 */
export function requiredPrice(offer: Prices): number | null {
  const price = offer.format === 'fixedPrice' ? offer.buyNowPriceEur : offer.startPriceEur
  return price !== null && price > 0 ? price : null
}

/**
 * What is wrong with the prices of the chosen format, in plain German; empty = fine. An auction
 * needs a start price and, if it has Sofort-Kaufen, that 30 % above it. A fixed-price listing
 * needs its price, and the minimum for Preisvorschläge, if any, below it (eBay error 22003).
 */
export function priceProblems(offer: Prices): string[] {
  const price = requiredPrice(offer)
  if (offer.format === 'fixedPrice') {
    const minOffer = offer.startPriceEur
    if (price === null) return ['Kein Sofort-Kaufen-Preis.']
    return minOffer !== null && (minOffer <= 0 || minOffer >= price)
      ? ['Der Mindestbetrag für Preisvorschläge muss unter dem Sofort-Kaufen-Preis liegen.']
      : []
  }
  if (price === null) return ['Kein Startpreis.']
  const buyNow = offer.buyNowPriceEur
  return buyNow !== null && buyNow < minBuyNow(price)
    ? [`Sofort-Kaufen muss mindestens ${minBuyNow(price)} € sein.`]
    : []
}

/**
 * What is still missing or wrong before the listing can be created (Id 9). Empty = ready.
 * Plain German sentences, shown as a list in the Zusammenfassung.
 */
export function listingProblems(offer: Offer, now: Date = new Date()): string[] {
  const problems: string[] = []
  if (offer.pictureIds.length === 0) problems.push('Keine Bilder ausgewählt.')
  // Counted is what would go to eBay: in a bundle the proposed set joins pictures of one part.
  const pictureCount = wantedEbayPictures(offer).length
  if (pictureCount > EBAY_MAX_PICTURES) {
    problems.push(
      `${pictureCount} Bilder; eBay nimmt höchstens ${EBAY_MAX_PICTURES}. Nimm oben im Bildersatz welche heraus.`
    )
  }
  if (!offer.title.trim()) problems.push('Kein Titel.')
  if (offer.title.length > 80) problems.push('Titel länger als 80 Zeichen.')
  if (!offer.ebayCategory) problems.push('Keine eBay-Kategorie gewählt.')
  for (const name of missingRequiredAspects(offer)) {
    problems.push(`Pflichtmerkmal „${name}“ fehlt (Schritt Kategorie & Merkmale).`)
  }
  if (!offer.conditionId) problems.push('Kein Zustand gewählt.')
  problems.push(...priceProblems(offer))
  const shipBy = shipByProblem(offer, now)
  if (shipBy) problems.push(shipBy)
  return problems
}
