import { ENVELOPE_PADDING_CM, boxSizeFor, type Dimensions } from './boxSize'
import { DHL_TIERS, type ShippingTier, type TierKind } from './dhlPrices'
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
 * The tier of a kind to propose for an item: the cheapest one it fits into, whatever the
 * carrier (at the same price DHL, which is listed first); null when nothing fits. Envelope
 * tiers are checked against the envelope (item + 2 cm), box tiers against the box (item + 10 cm).
 */
export function cheapestTier(
  packed: { envelope: Dimensions; box: Dimensions },
  weightKg: number,
  kind: TierKind
): ShippingTier | null {
  return (
    SHIPPING_TIERS.filter(
      (tier) => tier.kind === kind && fitsTier(packed[tier.packaging], weightKg, tier)
    ).sort((a, b) => a.priceEur - b.priceEur)[0] ?? null
  )
}

export interface ShippingEstimate {
  box: Dimensions
  envelope: Dimensions
  /** Proposed low-cost option (Warensendung, Päckchen) or null. */
  cheap: ShippingTier | null
  /** Proposed parcel with tracking and 500 EUR liability (DHL or Hermes) or null. */
  insured: ShippingTier | null
}

/**
 * Shipping estimate for an item (Id 8): box = item + padding, mapped to the cheapest tier of
 * each kind. Returns null when size or weight are unknown; then I pick tiers by hand.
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
      insured: cheapestTier(packed, weightKg, 'insured')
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
 * The tier to use for a kind: my explicit choice (id or 'none'), else the automatic estimate.
 */
export function resolveTier(
  choice: string | null,
  estimate: ShippingEstimate | null,
  kind: TierKind
): ShippingTier | null {
  if (choice === NO_TIER) return null
  if (choice) return tierById(choice)
  return estimate ? estimate[kind] : null
}
