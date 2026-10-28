import { composeDescription } from '../listingText'
import { estimateShipping, resolveTier } from '../shipping/dhl'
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
  durationDays: number
  /** ISO timestamp for a scheduled start, null = start now. */
  scheduleTime: string | null
  handlingDays: number | null
  pictureUrls: string[]
  aspects: { name: string; value: string }[]
  shippingServices: { service: string; costEur: number }[]
  location: { postalCode: string; city: string }
  policies: { paymentPolicyId: string; returnPolicyId: string }
}

export interface SellerSetup {
  postalCode: string
  city: string
  paymentPolicyId: string
  returnPolicyId: string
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
  const estimate = estimateShipping(offer.dimensionsCm, offer.weightKg)
  const tiers = [
    resolveTier(offer.shippingCheapTierId, estimate, 'cheap'),
    resolveTier(offer.shippingInsuredTierId, estimate, 'insured')
  ].filter((t): t is NonNullable<typeof t> => t !== null)
  return {
    title: offer.title.trim().slice(0, 80),
    descriptionHtml: composeDescription(offer),
    categoryId: offer.ebayCategory.id,
    conditionId: offer.conditionId,
    conditionText: offer.conditionText.trim(),
    startPriceEur: offer.startPriceEur,
    buyNowPriceEur: offer.buyNowPriceEur,
    durationDays: offer.durationDays,
    scheduleTime,
    handlingDays: offer.shipByDate ? handlingDaysFor(now, parseIsoDate(offer.shipByDate)) : null,
    pictureUrls,
    aspects: offer.aspects.filter((a) => a.name.trim() && a.value.trim()),
    shippingServices: [
      ...tiers.map((t) => ({ service: t.ebayService, costEur: t.priceEur })),
      { service: EBAY_PICKUP_SERVICE, costEur: 0 }
    ],
    location: { postalCode: setup.postalCode, city: setup.city },
    policies: { paymentPolicyId: setup.paymentPolicyId, returnPolicyId: setup.returnPolicyId }
  }
}

const money = (eur: number): string => eur.toFixed(2)

/** The `<Item>` block shared by VerifyAddItem and AddItem. */
export function buildItemXml(input: ListingInput): string {
  return [
    '<Item>',
    tag('Title', input.title),
    tag('Description', input.descriptionHtml),
    `<PrimaryCategory>${tag('CategoryID', input.categoryId)}</PrimaryCategory>`,
    tag('StartPrice', money(input.startPriceEur)),
    input.buyNowPriceEur !== null ? tag('BuyItNowPrice', money(input.buyNowPriceEur)) : '',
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
          .map(
            (a) => `<NameValueList>${tag('Name', a.name)}${tag('Value', a.value)}</NameValueList>`
          )
          .join('')}</ItemSpecifics>`
      : '',
    `<SellerProfiles><SellerPaymentProfile>${tag('PaymentProfileID', input.policies.paymentPolicyId)}</SellerPaymentProfile><SellerReturnProfile>${tag('ReturnProfileID', input.policies.returnPolicyId)}</SellerReturnProfile></SellerProfiles>`,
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
