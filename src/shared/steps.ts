import { requiredPrice } from './listingChecks'
import type { Offer } from './types'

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

type StepOffer = Pick<
  Offer,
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
      return requiredPrice(offer) !== null ? null : 'einen Preis eintragen'
    default:
      return null
  }
}

/**
 * Whether the step bar may jump to a step: every step before it is complete, i.e. "Weiter" would
 * go on from each of them (Id 3, changed 2026-12-02). Otherwise the first gap in plain German,
 * e.g. "Erst im Schritt „Zustand“ den Zustand wählen".
 */
export function stepBlockedBy(index: number, offer: StepOffer): string | null {
  for (const step of STEPS.slice(0, index)) {
    const missing = stepMissing(step.key, offer)
    if (missing) return `Erst im Schritt „${step.label}“ ${missing}`
  }
  return null
}
