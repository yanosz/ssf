import { composeDescription } from '../listingText'
import { ebayPictures } from '../pictureVariant'
import type { Offer, OfferStatus, SentListing } from '../types'
import { listingAspects, shippingServices, type ListingPart } from './addItem'
import { tag } from './xml'

/**
 * "Bei eBay ändern" (Id 9): what of a listed offer is only in the app so far, and what a
 * ReviseItem has to send for it. The offer keeps what was last sent (`offer.ebay.sent`).
 */

/** What "Bei eBay ändern" did: the offer as saved, eBay's refusal in plain German, what was sent. */
export interface ReviseResult {
  offer: Offer
  error: string | null
  parts: ListingPart[]
}

/** Every part, in the order the Zusammenfassung names them. */
export const LISTING_PARTS: ListingPart[] = [
  'title',
  'description',
  'category',
  'condition',
  'price',
  'shipping',
  'specifics',
  'pictures'
]

export const PART_LABEL: Record<ListingPart, string> = {
  title: 'Titel',
  description: 'Beschreibung',
  category: 'Kategorie',
  condition: 'Zustand',
  price: 'Preis',
  shipping: 'Versand',
  specifics: 'Merkmale',
  pictures: 'Bilder'
}

/** The listing as the offer would send it now; `now` is the time it is sent. */
export function sentListingOf(offer: Offer, now: Date): SentListing {
  const auction = offer.format === 'auction'
  return {
    sentAt: now.toISOString(),
    title: offer.title.trim().slice(0, 80),
    description: composeDescription(offer),
    categoryId: offer.ebayCategory?.id ?? null,
    conditionId: offer.conditionId,
    conditionText: offer.conditionText.trim(),
    format: offer.format,
    startPriceEur: offer.startPriceEur,
    buyNowPriceEur: offer.buyNowPriceEur,
    durationDays: auction ? offer.durationDays : null,
    shipping: shippingServices(offer),
    shipByDate: offer.shipByDate,
    aspects: listingAspects(offer),
    pictures: JSON.stringify(ebayPictures(offer))
  }
}

/** The fields of SentListing that make up each part. */
const PART_FIELDS: Record<ListingPart, (keyof SentListing)[]> = {
  title: ['title'],
  description: ['description'],
  category: ['categoryId'],
  condition: ['conditionId', 'conditionText'],
  price: ['format', 'startPriceEur', 'buyNowPriceEur', 'durationDays'],
  shipping: ['shipping', 'shipByDate'],
  specifics: ['aspects'],
  pictures: ['pictures']
}

/**
 * The parts in which the offer differs from what was last sent to eBay; empty = the same. null
 * when the app does not know what was sent (listed before it kept that): it may differ.
 */
export function unsentParts(offer: Offer): ListingPart[] | null {
  const sent = offer.ebay.sent
  if (!sent) return null
  const now = sentListingOf(offer, new Date(sent.sentAt))
  // pictures not known (null) differ from any set
  return LISTING_PARTS.filter((part) =>
    PART_FIELDS[part].some((field) => JSON.stringify(sent[field]) !== JSON.stringify(now[field]))
  )
}

/** "Titel, Beschreibung und Bilder". */
export function partsText(parts: ListingPart[]): string {
  const labels = parts.map((p) => PART_LABEL[p])
  return labels.length <= 1
    ? (labels[0] ?? '')
    : `${labels.slice(0, -1).join(', ')} und ${labels[labels.length - 1]}`
}

/** The status in which a listing on eBay can be revised (Id 9). */
export function canBeRevised(status: OfferStatus): boolean {
  return status === 'live' || status === 'scheduled'
}

/**
 * Fields a revision removes from the listing (DeletedField): what the last sending had and the
 * offer no longer has. Without a record of it nothing is removed, so nothing is lost by a guess.
 */
export function deletedFields(
  offer: Offer,
  parts: ListingPart[],
  sent: SentListing | null | undefined
): string[] {
  if (!sent) return []
  const fields: string[] = []
  if (
    parts.includes('condition') &&
    sent.conditionText &&
    sent.conditionId !== '1000' &&
    (offer.conditionId === '1000' || !offer.conditionText.trim())
  ) {
    fields.push('Item.ConditionDescription')
  }
  if (parts.includes('price') && sent.format === offer.format) {
    if (offer.format === 'auction' && sent.buyNowPriceEur !== null && offer.buyNowPriceEur === null)
      fields.push('Item.BuyItNowPrice')
    if (
      offer.format === 'fixedPrice' &&
      sent.startPriceEur !== null &&
      offer.startPriceEur === null
    )
      fields.push('Item.ListingDetails.MinimumBestOfferPrice')
  }
  return fields
}

/** GetItem before a revision: whether the listing still runs, and in which format. */
export function buildGetBeforeReviseXml(itemId: string): string {
  const selectors = ['ListingStatus', 'QuantitySold', 'StartTime', 'ListingType']
  return `<?xml version="1.0" encoding="utf-8"?><GetItemRequest xmlns="urn:ebay:apis:eBLBaseComponents">${tag('ErrorLanguage', 'de_DE')}${tag('ItemID', itemId)}${selectors.map((s) => tag('OutputSelector', s)).join('')}</GetItemRequest>`
}

/**
 * eBay cannot turn an auction into a fixed price or back. When the offer's format is not the
 * listing's (eBay's ListingType), plain German on what to do; null when they match.
 */
export function formatProblem(
  offer: Pick<Offer, 'format'>,
  listingType: string | null
): string | null {
  const onEbay =
    listingType === 'Chinese' ? 'auction' : listingType === 'FixedPriceItem' ? 'fixedPrice' : null
  if (onEbay === null || onEbay === offer.format) return null
  const [there, here] =
    onEbay === 'auction'
      ? ['als Auktion', '„Auktion“']
      : ['als Festpreis mit Preisvorschlag', '„Festpreis mit Preisvorschlag“']
  return `Bei eBay läuft das Angebot ${there}; das lässt sich bei einem laufenden Angebot nicht ändern. Wähle im Schritt Preis wieder ${here}, oder beende das Angebot bei eBay und lege es hier neu an.`
}

/** Why a listing that no longer runs cannot be revised, in plain German. */
export function notRunningText(status: OfferStatus): string {
  const what =
    status === 'sold'
      ? 'inzwischen verkauft'
      : status === 'deleted'
        ? 'gelöscht'
        : 'inzwischen beendet'
  return `Das Angebot ist bei eBay ${what}. Nichts geändert.`
}

/**
 * eBay's refusal of a revision, with what may be the reason: an auction with bids or in its last
 * 12 hours takes no new title, description or item specifics (ReviseItem docs).
 */
export function reviseRefusedText(ebayText: string, offer: Pick<Offer, 'format'>): string {
  const hint =
    offer.format === 'auction'
      ? ' Hat die Auktion schon Gebote oder endet sie in weniger als 12 Stunden, lässt eBay Titel, Beschreibung und Merkmale nicht mehr ändern; die Beschreibung kannst du dann auf ebay.de ergänzen.'
      : ''
  return `eBay lehnt die Änderung ab:\n${ebayText || 'ohne Begründung'}\nDie Änderungen sind weiter nur in der App.${hint}`
}
