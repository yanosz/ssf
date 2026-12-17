import { ENVELOPE_PADDING_CM, boxSizeFor, type Dimensions } from './boxSize'
import type { Offer } from '../types'
import {
  DHL_TIERS,
  EBAY_PARCEL_SERVICE,
  type Carrier,
  type ShippingTier,
  type TierKind
} from './dhlPrices'
import { HERMES_TIERS } from './hermesPrices'

/** Every tier the app knows, DHL and Hermes. */
export const SHIPPING_TIERS: ShippingTier[] = [...DHL_TIERS, ...HERMES_TIERS]

/** True when a box (length >= width >= height) and weight fit into the tier. */
export function fitsTier(box: Dimensions, weightKg: number, tier: ShippingTier): boolean {
  const [maxL, maxW, maxH] = tier.maxCm
  return (
    weightKg <= tier.maxKg &&
    box.lengthCm <= maxL &&
    box.widthCm <= maxW &&
    box.heightCm <= maxH &&
    (tier.maxLongPlusShortCm === undefined ||
      box.lengthCm + box.heightCm <= tier.maxLongPlusShortCm)
  )
}

/**
 * The cheapest tier of a kind the item fits into, optionally of one carrier only (at the same
 * price DHL, which is listed first); null when nothing fits. Envelope tiers are checked against
 * the envelope (item + 2 cm), box tiers against the box (item + 10 cm).
 */
export function cheapestTier(
  packed: { envelope: Dimensions; box: Dimensions },
  weightKg: number,
  kind: TierKind,
  carrier?: Carrier
): ShippingTier | null {
  return (
    SHIPPING_TIERS.filter(
      (tier) =>
        tier.kind === kind &&
        (carrier === undefined || tier.carrier === carrier) &&
        fitsTier(packed[tier.packaging], weightKg, tier)
    ).sort((a, b) => a.priceEur - b.priceEur)[0] ?? null
  )
}

/**
 * The slots I fill in Versand (Id 8): one low-cost option, a DHL and a Hermes parcel. The
 * parcels become one carrier-neutral option in the listing (`listingShipping`).
 */
type ShippingSlot = 'cheap' | 'dhl' | 'hermes'
export const SHIPPING_SLOTS: ShippingSlot[] = ['cheap', 'dhl', 'hermes']

/** The offer field that holds my choice for a slot. */
export const SLOT_FIELD = {
  cheap: 'shippingCheapTierId',
  dhl: 'shippingInsuredTierId',
  hermes: 'shippingHermesTierId'
} as const

/**
 * The tiers that can be chosen for a slot. The Hermes slot also offers the Hermes Päckchen (which
 * the low-cost slot offers too), so I can make it the Hermes choice by hand; automatically that
 * slot still gets the cheapest Hermes Paket, because only the Pakete are insured up to 500 EUR.
 */
export function slotTiers(slot: ShippingSlot): ShippingTier[] {
  return SHIPPING_TIERS.filter((tier) =>
    slot === 'cheap'
      ? tier.kind === 'cheap'
      : slot === 'hermes'
        ? tier.carrier === 'Hermes'
        : tier.kind === 'insured' && tier.carrier === 'DHL'
  )
}

interface ShippingEstimate {
  box: Dimensions
  envelope: Dimensions
  /** Cheapest low-cost option (Warensendung, Päckchen; any carrier) or null. */
  cheap: ShippingTier | null
  /** Cheapest DHL Paket (tracking, 500 EUR liability) or null. */
  dhl: ShippingTier | null
  /** Cheapest Hermes Paket (tracking, 500 EUR liability) or null. */
  hermes: ShippingTier | null
}

/**
 * Shipping estimate for an item (Id 8): box = item + padding, mapped to the cheapest tier of
 * each slot. Returns null when size or weight are unknown; then I pick tiers by hand.
 */
export function estimateShipping(
  item: { length: number; width: number; height: number } | null,
  weightKg: number | null
): ShippingEstimate | null {
  if (!item || weightKg === null || !(weightKg > 0)) return null
  try {
    const dims = { lengthCm: item.length, widthCm: item.width, heightCm: item.height }
    const packed = { box: boxSizeFor(dims), envelope: boxSizeFor(dims, ENVELOPE_PADDING_CM) }
    return {
      ...packed,
      cheap: cheapestTier(packed, weightKg, 'cheap'),
      dhl: cheapestTier(packed, weightKg, 'insured', 'DHL'),
      hermes: cheapestTier(packed, weightKg, 'insured', 'Hermes')
    }
  } catch {
    return null
  }
}

export function tierById(id: string | null): ShippingTier | null {
  return SHIPPING_TIERS.find((t) => t.id === id) ?? null
}

/** 'none' in an offer's tier field means "do not offer this kind". */
export const NO_TIER = 'none'

/**
 * The tier to use for a slot: my explicit choice (id or 'none'), else the automatic estimate.
 */
export function resolveTier(
  choice: string | null | undefined,
  estimate: ShippingEstimate | null,
  slot: ShippingSlot
): ShippingTier | null {
  if (choice === NO_TIER) return null
  if (choice) return tierById(choice)
  return estimate ? estimate[slot] : null
}

/** The offer fields that decide its shipping options. */
export type ShippingFields = Pick<
  Offer,
  | 'dimensionsCm'
  | 'weightKg'
  | 'shippingCheapTierId'
  | 'shippingInsuredTierId'
  | 'shippingHermesTierId'
>

/**
 * One shipping option of the listing besides pickup (Id 8), as the buyer sees it.
 * - 'tier': the low-cost tier, under its own name and service code.
 * - 'parcel': "Paketversand" (DE_Paket) at the lower price of the DHL and the Hermes parcel that
 *   are there (`tiers`, DHL first); I pick the carrier after the sale.
 */
export interface ShippingOption {
  kind: 'tier' | 'parcel'
  /** The name the buyer sees on ebay.de (for a 'tier' the tier's name). */
  name: string
  ebayService: string
  priceEur: number
  tiers: ShippingTier[]
}

/** The line in the eBay description when a parcel is offered (Id 8); Jan's wording. */
export const PARCEL_LINE =
  'Das Paket wird je nach Verfügbarkeit mit DHL oder Hermes gesendet. Versand an Packstation nur nach Absprache.'

/**
 * What the listing carries besides pickup (Id 8), the one list the listing, Versand, the
 * Zusammenfassung and the price proposal use: the options, cheapest first, and the line for the
 * description (null = none). The buyer never chooses the carrier: whatever the DHL and the
 * Hermes slot hold becomes one "Paketversand" at the lower price, also when only one carrier
 * fits, because the real box may end up a few mm or grams over the estimate. A tier that the
 * low-cost slot already offers counts once, as the low-cost option.
 */
export function listingShipping(offer: ShippingFields): {
  options: ShippingOption[]
  descriptionLine: string | null
} {
  const estimate = estimateShipping(offer.dimensionsCm, offer.weightKg)
  const seen = new Set<string>()
  const slotTier = (slot: ShippingSlot): ShippingTier | null => {
    const tier = resolveTier(offer[SLOT_FIELD[slot]], estimate, slot)
    if (!tier || seen.has(tier.id)) return null
    seen.add(tier.id)
    return tier
  }
  const options: ShippingOption[] = []
  const cheap = slotTier('cheap')
  if (cheap) {
    options.push({
      kind: 'tier',
      name: cheap.name,
      ebayService: cheap.ebayService,
      priceEur: cheap.priceEur,
      tiers: [cheap]
    })
  }
  const parcels = [slotTier('dhl'), slotTier('hermes')].filter((t): t is ShippingTier => !!t)
  if (parcels.length > 0) {
    options.push({
      kind: 'parcel',
      name: 'Paketversand',
      ebayService: EBAY_PARCEL_SERVICE,
      priceEur: Math.min(...parcels.map((t) => t.priceEur)),
      tiers: parcels
    })
  }
  // stable: at the same price the low-cost option stays before the parcel
  return {
    options: options.sort((a, b) => a.priceEur - b.priceEur),
    descriptionLine: parcels.length > 0 ? PARCEL_LINE : null
  }
}
