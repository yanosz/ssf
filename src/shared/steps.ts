import { finnPackageSize } from './finn'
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
export interface Step {
  key: StepKey
  label: string
}

/** What an ad on Kleinanzeigen or finn.no has no use for (Ids 39, 40): eBay's category, shipping. */
const EBAY_ONLY: readonly StepKey[] = ['details', 'shipping']
const SHORT_WAY: readonly Step[] = STEPS.filter((s) => !EBAY_ONLY.includes(s.key))

/** The short way of a finn.no offer, in Norwegian (Id 40). */
const FINN_STEPS: readonly Step[] = [
  { key: 'pictures', label: 'Bilder' },
  { key: 'item', label: 'Artikkel' },
  { key: 'condition', label: 'Tilstand' },
  { key: 'price', label: 'Pris' },
  { key: 'summary', label: 'Oppsummering' }
]

/**
 * The pages of an offer's wizard: all of them for eBay, the shorter way for Kleinanzeigen and
 * finn.no, the latter with Norwegian names.
 */
export function stepsFor(platform: Platform | undefined): readonly Step[] {
  if (platform === 'finn') return FINN_STEPS
  return platform === 'kleinanzeigen' ? SHORT_WAY : STEPS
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
> &
  Partial<Pick<Offer, 'finnHandover' | 'finnPackageSize' | 'priceProposalNok'>>

/** What a step of a finn.no offer still needs, in Norwegian; FINN takes an ad without a price. */
function finnStepMissing(key: StepKey, offer: StepOffer): string | null {
  switch (key) {
    case 'pictures':
      return offer.pictureIds.length > 0 ? null : 'velg bilder'
    case 'item':
      return offer.title.trim().length > 0 ? null : 'skriv inn en tittel'
    case 'condition':
      return offer.conditionId !== null ? null : 'velg tilstanden'
    case 'price':
      return offer.finnHandover === 'fiksFerdig' && finnPackageSize(offer) === null
        ? 'velg pakkestørrelse for Fiks ferdig'
        : null
    default:
      return null
  }
}

/**
 * What a step still needs before "Weiter" goes on, in the offer's language (German, Norwegian
 * for finn.no); null when it has it.
 */
export function stepMissing(key: StepKey, offer: StepOffer): string | null {
  if (offer.platform === 'finn') return finnStepMissing(key, offer)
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
 * complete, i.e. "Weiter" would go on from each of them (Id 38). Otherwise the first gap in the
 * offer's language, e.g. "Erst im Schritt „Zustand“ den Zustand wählen", for finn.no "Først i
 * trinnet «Tilstand»: velg tilstanden".
 */
export function stepBlockedBy(index: number, offer: StepOffer): string | null {
  for (const step of stepsFor(offer.platform).slice(0, index)) {
    const missing = stepMissing(step.key, offer)
    if (!missing) continue
    return offer.platform === 'finn'
      ? `Først i trinnet «${step.label}»: ${missing}`
      : `Erst im Schritt „${step.label}“ ${missing}`
  }
  return null
}
