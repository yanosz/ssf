import { isProductNumber } from '../ean'
import { composeDescription } from '../listingText'
import { offeredTiers } from '../shipping/dhl'
import { EBAY_PICKUP_SERVICE } from '../shipping/dhlPrices'
import { handlingDaysFor, parseIsoDate } from '../shipping/handling'
import type { Offer } from '../types'
import { tag } from './xml'

/** Everything the Trading API AddItem needs, derived from an offer (Id 9, Id 10). */
export interface ListingInput {
  title: string
  descriptionHtml: string
  categoryId: string
  conditionId: string
  conditionText: string
  startPriceEur: number
  buyNowPriceEur: number | null
  /** Preisvorschlag (Id 34); never together with Sofort-Kaufen. */
  bestOffer: boolean
  durationDays: number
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
 * The Sofort-Kaufen price the listing gets (Id 34): on an auction eBay takes either Sofort-Kaufen
 * or Preisvorschlag, never both (error 21919483), so with Preisvorschlag chosen there is none.
 * The price I entered stays in the offer for switching back.
 */
export function listedBuyNowPrice(
  offer: Pick<Offer, 'bestOffer' | 'buyNowPriceEur'>
): number | null {
  return offer.bestOffer ? null : offer.buyNowPriceEur
}

/** Maps an offer to the listing input; `now` decides the handling time (Id 26). */
export function listingInputFromOffer(
  offer: Offer,
  pictureUrls: string[],
  setup: SellerSetup,
  now: Date,
  scheduleTime: string | null
): ListingInput {
  if (!offer.ebayCategory || !offer.conditionId || offer.startPriceEur === null) {
    throw new Error('Angebot unvollständig: Kategorie, Zustand und Startpreis sind nötig.')
  }
  const tiers = offeredTiers(offer)
  return {
    title: offer.title.trim().slice(0, 80),
    descriptionHtml: composeDescription(offer),
    categoryId: offer.ebayCategory.id,
    conditionId: offer.conditionId,
    conditionText: offer.conditionText.trim(),
    startPriceEur: offer.startPriceEur,
    buyNowPriceEur: listedBuyNowPrice(offer),
    bestOffer: offer.bestOffer === true,
    durationDays: offer.durationDays,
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

/** The `<Item>` block shared by VerifyAddItem and AddItem. */
export function buildItemXml(input: ListingInput): string {
  return [
    '<Item>',
    tag('Title', input.title),
    tag('Description', input.descriptionHtml),
    `<PrimaryCategory>${tag('CategoryID', input.categoryId)}</PrimaryCategory>`,
    tag('StartPrice', money(input.startPriceEur)),
    input.buyNowPriceEur !== null ? tag('BuyItNowPrice', money(input.buyNowPriceEur)) : '',
    // The start price is my minimum: eBay declines lower proposals by itself.
    input.bestOffer && input.buyNowPriceEur === null
      ? `<BestOfferDetails>${tag('BestOfferEnabled', 'true')}</BestOfferDetails><ListingDetails>${tag('MinimumBestOfferPrice', money(input.startPriceEur))}</ListingDetails>`
      : '',
    tag('ListingType', 'Chinese'),
    tag('ListingDuration', `Days_${input.durationDays}`),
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
