import { missingRequiredAspects } from './ebay/aspects'
import { EBAY_MAX_PICTURES, wantedEbayPictures } from './pictureVariant'
import { addDays } from './shipping/handling'
import type { Offer } from './types'

/** eBay allows scheduling at most 21 days ahead (Id 9); the app always uses the maximum. */
export const SCHEDULE_DAYS_AHEAD = 21

export function scheduledStart(now: Date): Date {
  return addDays(now, SCHEDULE_DAYS_AHEAD)
}

/** eBay's rule: Sofort-Kaufen at least 30 % above the auction start price. */
export function minBuyNow(startPriceEur: number): number {
  return Math.ceil(startPriceEur * 1.3)
}

/**
 * What is still missing or wrong before the listing can be created (Id 9). Empty = ready.
 * Plain German sentences, shown as a list in the Zusammenfassung.
 */
export function listingProblems(offer: Offer): string[] {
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
  if (offer.startPriceEur === null || offer.startPriceEur <= 0) problems.push('Kein Startpreis.')
  // With Preisvorschlag chosen the Sofort-Kaufen price is not listed (Id 34), so it cannot be wrong.
  if (
    !offer.bestOffer &&
    offer.buyNowPriceEur !== null &&
    offer.startPriceEur !== null &&
    offer.buyNowPriceEur < minBuyNow(offer.startPriceEur)
  ) {
    problems.push(`Sofort-Kaufen muss mindestens ${minBuyNow(offer.startPriceEur)} € sein.`)
  }
  return problems
}
