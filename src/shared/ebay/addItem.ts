import { isProductNumber } from '../ean'
import { composeDescription } from '../listingText'
import { offeredTiers } from '../shipping/dhl'
import { EBAY_PICKUP_SERVICE } from '../shipping/dhlPrices'
import { handlingDaysFor, parseIsoDate } from '../shipping/handling'
import { requiredPrice, shipByProblem } from '../listingChecks'
import type { Offer } from '../types'
import { tag } from './xml'

/**
 * How the listing is sold (Id 34). An auction has a start price, an optional Sofort-Kaufen price
 * and a duration. A fixed-price listing has its price, takes Preisvorschläge and runs until it
 * is sold or ended; eBay declines proposals below `minOfferEur` by itself (null = none).
 */
type ListingPricing =
  | {
      format: 'auction'
      startPriceEur: number
      buyNowPriceEur: number | null
      durationDays: number
    }
  | { format: 'fixedPrice'; priceEur: number; minOfferEur: number | null }

/** Everything the Trading API AddItem needs, derived from an offer (Id 9, Id 10). */
export interface ListingInput {
  title: string
  descriptionHtml: string
  categoryId: string
  conditionId: string
  conditionText: string
  pricing: ListingPricing
  /** ISO timestamp for a scheduled start, null = start now. */
  scheduleTime: string | null
  handlingDays: number | null
  pictureUrls: string[]
  aspects: { name: string; value: string }[]
  shippingServices: { service: string; costEur: number }[]
  location: { postalCode: string; city: string }
}

/** Where the item is: PLZ and Ort from Einstellungen. */
export interface SellerSetup {
  postalCode: string
  city: string
}

/**
 * The offer's prices as the listing gets them (Id 34). The offer keeps one pair of prices for
 * both formats: the least I accept (`startPriceEur`) and the price to buy at once
 * (`buyNowPriceEur`). null when the price the format cannot do without is missing.
 */
export function pricingFromOffer(
  offer: Pick<Offer, 'format' | 'startPriceEur' | 'buyNowPriceEur' | 'durationDays'>
): ListingPricing | null {
  const price = requiredPrice(offer)
  if (price === null) return null
  return offer.format === 'fixedPrice'
    ? { format: 'fixedPrice', priceEur: price, minOfferEur: offer.startPriceEur }
    : {
        format: 'auction',
        startPriceEur: price,
        buyNowPriceEur: offer.buyNowPriceEur,
        durationDays: offer.durationDays
      }
}

/** Maps an offer to the listing input; `now` decides the handling time (Id 26). */
export function listingInputFromOffer(
  offer: Offer,
  pictureUrls: string[],
  setup: SellerSetup,
  now: Date,
  scheduleTime: string | null
): ListingInput {
  const pricing = pricingFromOffer(offer)
  if (!offer.ebayCategory || !offer.conditionId || pricing === null) {
    throw new Error('Angebot unvollständig: Kategorie, Zustand und Preis sind nötig.')
  }
  // a passed ship-by day would become "ships on the day of payment" (Id 26)
  const shipBy = shipByProblem(offer, now)
  if (shipBy) throw new Error(shipBy)
  return {
    title: offer.title.trim().slice(0, 80),
    descriptionHtml: composeDescription(offer),
    categoryId: offer.ebayCategory.id,
    conditionId: offer.conditionId,
    conditionText: offer.conditionText.trim(),
    pricing,
    scheduleTime,
    handlingDays: offer.shipByDate ? handlingDaysFor(now, parseIsoDate(offer.shipByDate)) : null,
    pictureUrls,
    aspects: listingAspects(offer),
    shippingServices: shippingServices(offer),
    location: { postalCode: setup.postalCode, city: setup.city }
  }
}

/** The item specifics that go to eBay: those with a name and a value. */
export function listingAspects(offer: Pick<Offer, 'aspects'>): Offer['aspects'] {
  return offer.aspects.filter((a) => a.name.trim() && a.value.trim())
}

/** The shipping options of the listing (Id 8): the offered tiers, cheapest first, pickup last. */
export function shippingServices(offer: Offer): ListingInput['shippingServices'] {
  return [
    ...offeredTiers(offer).map((t) => ({ service: t.ebayService, costEur: t.priceEur })),
    { service: EBAY_PICKUP_SERVICE, costEur: 0 }
  ]
}

const money = (eur: number): string => eur.toFixed(2)

/** eBay rejects an item specific whose name or value is longer than this (error 21919308). */
export const ASPECT_MAX = 65

/**
 * The value(s) eBay gets for one item specific. A value within the limit goes as it is. A longer
 * one is usually a list ("Laser, Arbeitslicht, Pendelhub, …"): eBay takes several values per
 * specific, so it is split at commas and semicolons. A single part that is still too long is cut
 * at the last word that fits.
 */
export function aspectValues(value: string): string[] {
  const whole = value.trim()
  if (whole.length <= ASPECT_MAX) return whole ? [whole] : []
  const values: string[] = []
  for (const part of whole.split(/\s*[,;]\s*/)) {
    let text = part.trim()
    if (text.length > ASPECT_MAX) {
      const cut = text.slice(0, ASPECT_MAX + 1)
      text = cut.slice(0, cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : ASPECT_MAX).trim()
    }
    if (text && !values.includes(text)) values.push(text)
  }
  return values
}

/**
 * Price, format and duration. eBay's `StartPrice` is the start price of an auction and the price
 * of a fixed-price listing. Sofort-Kaufen (`BuyItNowPrice`) exists on auctions only, and there
 * eBay refuses Preisvorschlag next to it (error 21919483), so only the fixed-price listing takes
 * Preisvorschläge. A fixed-price listing has one duration on ebay.de, "Gültig bis auf Widerruf"
 * (GTC; eBay turns any other into it, warning 21920214), and a quantity, here always one.
 */
function pricingXml(pricing: ListingPricing, revise: boolean): string {
  // ReviseItem gets what can change: the format cannot (checked before, Id 9), a fixed price
  // stays one piece until sold.
  if (pricing.format === 'fixedPrice') {
    return [
      tag('StartPrice', money(pricing.priceEur)),
      `<BestOfferDetails>${tag('BestOfferEnabled', 'true')}</BestOfferDetails>`,
      pricing.minOfferEur !== null ? minOfferXml(pricing.minOfferEur) : '',
      revise ? '' : tag('ListingType', 'FixedPriceItem'),
      revise ? '' : tag('Quantity', 1),
      revise ? '' : tag('ListingDuration', 'GTC')
    ].join('')
  }
  return [
    tag('StartPrice', money(pricing.startPriceEur)),
    pricing.buyNowPriceEur !== null ? tag('BuyItNowPrice', money(pricing.buyNowPriceEur)) : '',
    revise ? '' : tag('ListingType', 'Chinese'),
    tag('ListingDuration', `Days_${pricing.durationDays}`)
  ].join('')
}

export function minOfferXml(minOfferEur: number): string {
  return `<ListingDetails>${tag('MinimumBestOfferPrice', money(minOfferEur))}</ListingDetails>`
}

/**
 * What the wizard can change in a listing that is on eBay, in the parts ReviseItem sends (Id 9).
 * Location (Einstellungen), returns and the schedule are no part: they are set by AddItem.
 */
export type ListingPart =
  | 'title'
  | 'description'
  | 'category'
  | 'price'
  | 'condition'
  | 'shipping'
  | 'pictures'
  | 'specifics'

/**
 * The pieces of the `<Item>` block in the order AddItem sends them; `part` says to which part of
 * a revision a piece belongs (none: AddItem only).
 */
function itemPieces(
  input: ListingInput,
  revise: boolean
): { part: ListingPart | null; xml: string }[] {
  return [
    { part: 'title', xml: tag('Title', input.title) },
    { part: 'description', xml: tag('Description', input.descriptionHtml) },
    {
      part: 'category',
      xml: `<PrimaryCategory>${tag('CategoryID', input.categoryId)}</PrimaryCategory>`
    },
    { part: 'price', xml: pricingXml(input.pricing, revise) },
    { part: null, xml: tag('ScheduleTime', input.scheduleTime) },
    {
      part: 'condition',
      xml:
        tag('ConditionID', input.conditionId) +
        // eBay allows a condition description for used items only.
        (input.conditionId !== '1000'
          ? tag('ConditionDescription', input.conditionText.slice(0, 1000))
          : '')
    },
    {
      part: null,
      xml:
        tag('Country', 'DE') +
        tag('Currency', 'EUR') +
        tag('Location', input.location.city) +
        tag('PostalCode', input.location.postalCode)
    },
    {
      part: 'shipping',
      xml: input.handlingDays !== null ? tag('DispatchTimeMax', input.handlingDays) : ''
    },
    {
      part: 'pictures',
      xml: `<PictureDetails>${input.pictureUrls.map((u) => tag('PictureURL', u)).join('')}</PictureDetails>`
    },
    {
      part: 'specifics',
      xml:
        input.aspects.length > 0
          ? `<ItemSpecifics>${input.aspects
              // an EAN that is no product number (a shop's own article number) would name a wrong item
              .filter(
                (a) => a.name.trim().toLowerCase() !== 'ean' || isProductNumber(a.value.trim())
              )
              .map(
                (a) =>
                  `<NameValueList>${tag('Name', a.name.trim().slice(0, ASPECT_MAX))}${aspectValues(
                    a.value
                  )
                    .map((value) => tag('Value', value))
                    .join('')}</NameValueList>`
              )
              .join('')}</ItemSpecifics>`
          : ''
    },
    // Private sale, no returns (Id 11), written into the listing itself. No business policies
    // (Rahmenbedingungen): payment is eBay's own handling and needs no field.
    {
      part: null,
      xml: '<ReturnPolicy><ReturnsAcceptedOption>ReturnsNotAccepted</ReturnsAcceptedOption></ReturnPolicy>'
    },
    {
      // the handling time alone changes nothing on eBay: the shipping options go along (Id 41)
      part: 'shipping',
      xml: `<ShippingDetails>${tag('ShippingType', 'Flat')}${input.shippingServices
        .map(
          (s, i) =>
            `<ShippingServiceOptions>${tag('ShippingServicePriority', i + 1)}${tag('ShippingService', s.service)}${tag('ShippingServiceCost', money(s.costEur))}</ShippingServiceOptions>`
        )
        .join('')}</ShippingDetails>`
    }
  ]
}

/** The `<Item>` block shared by VerifyAddItem and AddItem. */
function buildItemXml(input: ListingInput): string {
  return `<Item>${itemPieces(input, false)
    .map((p) => p.xml)
    .join('')}</Item>`
}

/**
 * ReviseItem for a listing on eBay (Id 9): the same pieces as AddItem, only those of the given
 * parts, without the schedule (a scheduled listing keeps its start). `deleted` names fields to
 * remove (DeletedField), e.g. a Sofort-Kaufen price I took out.
 */
export function buildReviseItemXml(
  itemId: string,
  input: ListingInput,
  parts: ListingPart[],
  deleted: string[] = []
): string {
  const pieces = itemPieces(input, true)
    .filter((p) => p.part !== null && parts.includes(p.part))
    .map((p) => p.xml)
    .join('')
  return `<?xml version="1.0" encoding="utf-8"?><ReviseItemRequest xmlns="urn:ebay:apis:eBLBaseComponents">${tag('ErrorLanguage', 'de_DE')}${deleted.map((d) => tag('DeletedField', d)).join('')}<Item>${tag('ItemID', itemId)}${pieces}</Item></ReviseItemRequest>`
}

/**
 * A changed fixed price drops the minimum for Preisvorschläge on eBay (ReviseItem docs, field
 * StartPrice); a second ReviseItem sets it again.
 */
export function buildReviseMinOfferXml(itemId: string, minOfferEur: number): string {
  return `<?xml version="1.0" encoding="utf-8"?><ReviseItemRequest xmlns="urn:ebay:apis:eBLBaseComponents">${tag('ErrorLanguage', 'de_DE')}<Item>${tag('ItemID', itemId)}${minOfferXml(minOfferEur)}</Item></ReviseItemRequest>`
}

export function buildAddItemXml(call: 'AddItem' | 'VerifyAddItem', input: ListingInput): string {
  return `<?xml version="1.0" encoding="utf-8"?><${call}Request xmlns="urn:ebay:apis:eBLBaseComponents">${tag('ErrorLanguage', 'de_DE')}${buildItemXml(input)}</${call}Request>`
}

export function buildEndItemXml(itemId: string): string {
  return `<?xml version="1.0" encoding="utf-8"?><EndItemRequest xmlns="urn:ebay:apis:eBLBaseComponents">${tag('ErrorLanguage', 'de_DE')}${tag('ItemID', itemId)}${tag('EndingReason', 'NotAvailable')}</EndItemRequest>`
}
