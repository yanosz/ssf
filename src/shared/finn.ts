import { fitTitle } from './ai/draft'
import { placeCondition } from './listingText'
import type { ConditionOption, FinnHandover, FinnPackageSize, Offer } from './types'

/**
 * finn.no (Id 40): what the app types into FINN's form "Ny annonse", from an offer made for
 * finn.no. Everything here is Norwegian (Bokmål). The form, its values and its addresses:
 * docs/spikes/finn-form.md.
 */

/** "Maks 80 tegn" above the title field. No limit on the text or the pictures was found. */
export const FINN_TITLE_MAX = 80

/**
 * The values of the form's "Tilstand" select, under the form's own values. A finn.no offer keeps
 * one of these ids in `conditionId` (it is sold on finn.no only, so there are no eBay ids).
 */
export const FINN_CONDITIONS: ConditionOption[] = [
  { id: '1', name: 'Helt ny - Uåpnet/med lapp' },
  { id: '2', name: 'Som ny - Ikke synlig brukt' },
  { id: '3', name: 'Pent brukt - I god stand' },
  { id: '4', name: 'Godt brukt - Synlig brukt' },
  { id: '5', name: 'Må fikses - Noen mangler/ødelagte deler' }
]
export const FINN_DEFAULT_CONDITION = '3'

/** One of FINN's package sizes for Fiks ferdig, as "Velg pakkestørrelse" shows it. */
export interface FinnPackage {
  id: FinnPackageSize
  /** The label of the radio button on FINN's page "Sending og overlevering". */
  label: string
  maxKg: number
  cm: { length: number; width: number; height: number }
}

/** Smallest first, in the order of FINN's page (seen 2026-12-06). */
export const FINN_PACKAGE_SIZES: readonly FinnPackage[] = [
  { id: 'liten', label: 'Liten', maxKg: 5, cm: { length: 35, width: 25, height: 12 } },
  { id: 'litenPluss', label: 'Liten Pluss', maxKg: 5, cm: { length: 50, width: 35, height: 20 } },
  { id: 'medium', label: 'Medium', maxKg: 10, cm: { length: 120, width: 60, height: 60 } },
  { id: 'stor', label: 'Stor', maxKg: 20, cm: { length: 120, width: 60, height: 60 } },
  { id: 'ekstraStor', label: 'Ekstra stor', maxKg: 35, cm: { length: 120, width: 60, height: 60 } }
]

/** The sixth choice on that page: no Fiks ferdig, pickup only. */
export const FINN_NO_SHIPPING_LABEL = 'Jeg kan ikke sende varen'

/**
 * The package size that goes to FINN: my choice, else the one the AI proposed with the price;
 * null with pickup only, or when the thing fits none of them.
 */
export function finnPackageSize(
  offer: Partial<Pick<Offer, 'finnHandover' | 'finnPackageSize' | 'priceProposalNok'>>
): FinnPackageSize | null {
  if (offer.finnHandover !== 'fiksFerdig') return null
  return offer.finnPackageSize ?? offer.priceProposalNok?.packageSize ?? null
}

/*
 * The fixed lines of a finn.no ad, the counterparts of the German ones (Ids 11, 32). Jan still
 * has to approve the wording (open in Id 40).
 */
export const FINN_SCOPE_LINE = 'Det som vises på bildene, følger med.'
export const FINN_PRIVATE_SALE_LINE = 'Privat salg. Selges som den er.'
export const FINN_HANDOVER_LINE: Record<FinnHandover, string> = {
  pickup: 'Må hentes.',
  fiksFerdig: 'Kan sendes med Fiks ferdig eller hentes.'
}

/** What the app puts into FINN's form. The category comes from FINN's own assistant. */
export interface FinnAd {
  title: string
  /** Plain text; line breaks and "•" are kept by the form. */
  description: string
  /** Whole NOK; null = the price field stays empty (FINN allows that). */
  priceNok: number | null
  /** The value of FINN's "Tilstand" select ("1" to "5"); null = the app leaves it alone. */
  condition: string | null
  handover: FinnHandover
  /** With Fiks ferdig the size to choose; null with pickup only. */
  packageSize: FinnPackageSize | null
}

type FinnOffer = Pick<
  Offer,
  | 'title'
  | 'bullets'
  | 'description'
  | 'conditionText'
  | 'conditionId'
  | 'priceNok'
  | 'finnHandover'
  | 'finnPackageSize'
  | 'priceProposalNok'
>

/**
 * An offer as an ad on finn.no: the title cut to 80 characters at a word, the text as plain
 * text (sentence, bullet points, my condition text, then the fixed lines, the private-sale line
 * last), the price, the condition, the handing over.
 */
export function finnAd(offer: FinnOffer): FinnAd {
  const { bullets, paragraph } = placeCondition(offer, 'nb')
  const parts = [
    offer.description.trim(),
    bullets.map((b) => `• ${b}`).join('\n'),
    paragraph ?? '',
    [FINN_SCOPE_LINE, FINN_HANDOVER_LINE[offer.finnHandover], FINN_PRIVATE_SALE_LINE].join('\n')
  ].filter(Boolean)
  const price = offer.priceNok
  return {
    title: fitTitle(offer.title, FINN_TITLE_MAX),
    description: parts.join('\n\n'),
    priceNok: price !== null && price >= 1 ? Math.round(price) : null,
    condition: FINN_CONDITIONS.some((c) => c.id === offer.conditionId) ? offer.conditionId : null,
    handover: offer.finnHandover,
    packageSize: finnPackageSize(offer)
  }
}

/** What keeps an offer from going to FINN, in Norwegian. */
export function finnProblems(
  offer: Pick<
    Offer,
    'title' | 'pictureIds' | 'finnHandover' | 'finnPackageSize' | 'priceProposalNok'
  >
): string[] {
  const problems: string[] = []
  if (!offer.title.trim()) problems.push('Ingen tittel.')
  if (offer.pictureIds.length === 0) problems.push('Ingen bilder.')
  if (offer.finnHandover === 'fiksFerdig' && finnPackageSize(offer) === null) {
    problems.push('Ingen pakkestørrelse for Fiks ferdig.')
  }
  return problems
}

/** "Lag ny annonse": a click on its Torget card makes a new draft (docs/spikes/finn-form.md). */
export const FINN_START_URL = 'https://www.finn.no/create-item/start'

/** Page 1 of an ad, "Torget"; also the address that opens a draft again. */
export function finnDraftUrl(finnkode: string): string {
  return `https://www.finn.no/recommerce/create/${finnkode}`
}

/** The ad as buyers see it ("Se på finn.no"). */
export function finnAdUrl(finnkode: string): string {
  return `https://www.finn.no/recommerce/forsale/item/${finnkode}`
}

/** A page of FINN's form: the start page, then its three pages in order. */
export interface FinnPage {
  page: 'start' | 'torget' | 'delivery' | 'products'
  /** The ad's FINN-kode; null on the start page. */
  finnkode: string | null
}

/** Which page of FINN's form an address is, with the FINN-kode in it; null for any other. */
export function finnPage(url: string): FinnPage | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'www.finn.no') return null
  const path = parsed.pathname.replace(/\/+$/, '')
  if (path === '/create-item/start') return { page: 'start', finnkode: null }
  const ad = /^\/recommerce\/(create|delivery)\/(\d+)$/.exec(path)
  if (ad) return { page: ad[1] === 'create' ? 'torget' : 'delivery', finnkode: ad[2] }
  if (path === '/recommerce/choose-products') {
    const adId = parsed.searchParams.get('adId')
    return { page: 'products', finnkode: adId && /^\d+$/.test(adId) ? adId : null }
  }
  return null
}
