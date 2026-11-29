import { ENVELOPE_PADDING_CM, boxSizeFor, type Dimensions } from './boxSize'
import type { Offer } from '../types'
import { DHL_TIERS, type Carrier, type ShippingTier, type TierKind } from './dhlPrices'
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
 * The shipping options a listing can carry besides pickup (Id 8): one low-cost option and one
 * option of each carrier, so the buyer chooses between DHL and Hermes.
 */
export type ShippingSlot = 'cheap' | 'dhl' | 'hermes'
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

export interface ShippingEstimate {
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

/**
 * The shipping options an offer carries besides pickup, cheapest first: what the listing gets
 * and what the buyer chooses from. Each tier once, even if two slots name the same one.
 */
export function offeredTiers(
  offer: Pick<
    Offer,
    | 'dimensionsCm'
    | 'weightKg'
    | 'shippingCheapTierId'
    | 'shippingInsuredTierId'
    | 'shippingHermesTierId'
  >
): ShippingTier[] {
  const estimate = estimateShipping(offer.dimensionsCm, offer.weightKg)
  const tiers = new Map<string, ShippingTier>()
  for (const slot of SHIPPING_SLOTS) {
    const tier = resolveTier(offer[SLOT_FIELD[slot]], estimate, slot)
    if (tier) tiers.set(tier.id, tier)
  }
  return [...tiers.values()].sort((a, b) => a.priceEur - b.priceEur)
}
