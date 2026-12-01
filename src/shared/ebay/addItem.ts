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
export type ListingPricing =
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
  const tiers = offeredTiers(offer)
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
    aspects: offer.aspects.filter((a) => a.name.trim() && a.value.trim()),
    shippingServices: [
      ...tiers.map((t) => ({ service: t.ebayService, costEur: t.priceEur })),
      { service: EBAY_PICKUP_SERVICE, costEur: 0 }
    ],
    location: { postalCode: setup.postalCode, city: setup.city }
  }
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
function pricingXml(pricing: ListingPricing): string {
  if (pricing.format === 'fixedPrice') {
    return [
      tag('StartPrice', money(pricing.priceEur)),
      `<BestOfferDetails>${tag('BestOfferEnabled', 'true')}</BestOfferDetails>`,
      pricing.minOfferEur !== null
        ? `<ListingDetails>${tag('MinimumBestOfferPrice', money(pricing.minOfferEur))}</ListingDetails>`
        : '',
      tag('ListingType', 'FixedPriceItem'),
      tag('Quantity', 1),
      tag('ListingDuration', 'GTC')
    ].join('')
  }
  return [
    tag('StartPrice', money(pricing.startPriceEur)),
    pricing.buyNowPriceEur !== null ? tag('BuyItNowPrice', money(pricing.buyNowPriceEur)) : '',
    tag('ListingType', 'Chinese'),
    tag('ListingDuration', `Days_${pricing.durationDays}`)
  ].join('')
}

/** The `<Item>` block shared by VerifyAddItem and AddItem. */
export function buildItemXml(input: ListingInput): string {
  return [
    '<Item>',
    tag('Title', input.title),
    tag('Description', input.descriptionHtml),
    `<PrimaryCategory>${tag('CategoryID', input.categoryId)}</PrimaryCategory>`,
    pricingXml(input.pricing),
    tag('ScheduleTime', input.scheduleTime),
    tag('ConditionID', input.conditionId),
    // eBay allows a condition description for used items only.
    input.conditionId !== '1000'
      ? tag('ConditionDescription', input.conditionText.slice(0, 1000))
      : '',
    tag('Country', 'DE'),
    tag('Currency', 'EUR'),
    tag('Location', input.location.city),
    tag('PostalCode', input.location.postalCode),
    input.handlingDays !== null ? tag('DispatchTimeMax', input.handlingDays) : '',
    `<PictureDetails>${input.pictureUrls.map((u) => tag('PictureURL', u)).join('')}</PictureDetails>`,
    input.aspects.length > 0
      ? `<ItemSpecifics>${input.aspects
          // an EAN that is no product number (a shop's own article number) would name a wrong item
          .filter((a) => a.name.trim().toLowerCase() !== 'ean' || isProductNumber(a.value.trim()))
          .map(
            (a) =>
              `<NameValueList>${tag('Name', a.name.trim().slice(0, ASPECT_MAX))}${aspectValues(
                a.value
              )
                .map((value) => tag('Value', value))
                .join('')}</NameValueList>`
          )
          .join('')}</ItemSpecifics>`
      : '',
    // Private sale, no returns (Id 11), written into the listing itself. No business policies
    // (Rahmenbedingungen): payment is eBay's own handling and needs no field.
    '<ReturnPolicy><ReturnsAcceptedOption>ReturnsNotAccepted</ReturnsAcceptedOption></ReturnPolicy>',
    `<ShippingDetails>${tag('ShippingType', 'Flat')}${input.shippingServices
      .map(
        (s, i) =>
          `<ShippingServiceOptions>${tag('ShippingServicePriority', i + 1)}${tag('ShippingService', s.service)}${tag('ShippingServiceCost', money(s.costEur))}</ShippingServiceOptions>`
      )
      .join('')}</ShippingDetails>`,
    '</Item>'
  ].join('')
}

export function buildAddItemXml(call: 'AddItem' | 'VerifyAddItem', input: ListingInput): string {
  return `<?xml version="1.0" encoding="utf-8"?><${call}Request xmlns="urn:ebay:apis:eBLBaseComponents">${tag('ErrorLanguage', 'de_DE')}${buildItemXml(input)}</${call}Request>`
}

export function buildEndItemXml(itemId: string): string {
  return `<?xml version="1.0" encoding="utf-8"?><EndItemRequest xmlns="urn:ebay:apis:eBLBaseComponents">${tag('ErrorLanguage', 'de_DE')}${tag('ItemID', itemId)}${tag('EndingReason', 'NotAvailable')}</EndItemRequest>`
}
