import { requiredPrice } from './listingChecks'
import type { Offer, Platform } from './types'

/** The wizard's pages in order (Id 3). */
export const STEPS = [
  { key: 'pictures', label: 'Bilder' },
  { key: 'item', label: 'Artikel' },
  { key: 'details', label: 'Kategorie & Merkmale' },
  { key: 'condition', label: 'Zustand' },
  { key: 'price', label: 'Preis' },
  { key: 'shipping', label: 'Versand' },
  { key: 'summary', label: 'Zusammenfassung' }
] as const

export type StepKey = (typeof STEPS)[number]['key']
type Step = (typeof STEPS)[number]

/** What an ad on Kleinanzeigen has no use for (Id 39): eBay's category and specifics, shipping. */
const EBAY_ONLY: readonly StepKey[] = ['details', 'shipping']

/** The pages of an offer's wizard: all of them for eBay, the shorter way for Kleinanzeigen. */
export function stepsFor(platform: Platform | undefined): readonly Step[] {
  return platform === 'kleinanzeigen' ? STEPS.filter((s) => !EBAY_ONLY.includes(s.key)) : STEPS
}

type StepOffer = Pick<
  Offer,
  | 'platform'
  | 'pictureIds'
  | 'title'
  | 'ebayCategory'
  | 'conditionId'
  | 'format'
  | 'startPriceEur'
  | 'buyNowPriceEur'
>

/** What a step still needs before "Weiter" goes on, in plain German; null when it has it. */
export function stepMissing(key: StepKey, offer: StepOffer): string | null {
  switch (key) {
    case 'pictures':
      return offer.pictureIds.length > 0 ? null : 'Bilder auswählen'
    case 'item':
      return offer.title.trim().length > 0 ? null : 'einen Titel eintragen'
    case 'details':
      return offer.ebayCategory !== null ? null : 'eine eBay-Kategorie wählen'
    case 'condition':
      return offer.conditionId !== null ? null : 'den Zustand wählen'
    case 'price':
      // Kleinanzeigen takes an ad without a price from the app: I type it into their form
      return offer.platform === 'kleinanzeigen' || requiredPrice(offer) !== null
        ? null
        : 'einen Preis eintragen'
    default:
      return null
  }
}

/**
 * Whether the step bar may jump to a step of the offer's wizard: every step before it is
 * complete, i.e. "Weiter" would go on from each of them (Id 38). Otherwise the first gap in
 * plain German, e.g. "Erst im Schritt „Zustand“ den Zustand wählen".
 */
export function stepBlockedBy(index: number, offer: StepOffer): string | null {
  for (const step of stepsFor(offer.platform).slice(0, index)) {
    const missing = stepMissing(step.key, offer)
    if (missing) return `Erst im Schritt „${step.label}“ ${missing}`
  }
  return null
}
