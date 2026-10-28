import { ENVELOPE_PADDING_CM, boxSizeFor, type Dimensions } from './boxSize'
import { DHL_TIERS, type DhlTier, type TierKind } from './dhlPrices'

/** True when a box (length >= width >= height) and weight fit into the tier. */
export function fitsTier(box: Dimensions, weightKg: number, tier: DhlTier): boolean {
  const [maxL, maxW, maxH] = tier.maxCm
  return (
    weightKg <= tier.maxKg && box.lengthCm <= maxL && box.widthCm <= maxW && box.heightCm <= maxH
  )
}

/**
 * Cheapest tier of a kind the item fits into; null when nothing fits. Envelope tiers are
 * checked against the envelope (item + 2 cm), box tiers against the box (item + 10 cm).
 */
export function cheapestTier(
  packed: { envelope: Dimensions; box: Dimensions },
  weightKg: number,
  kind: TierKind
): DhlTier | null {
  return (
    DHL_TIERS.find(
      (tier) => tier.kind === kind && fitsTier(packed[tier.packaging], weightKg, tier)
    ) ?? null
  )
}

export interface ShippingEstimate {
  box: Dimensions
  envelope: Dimensions
  /** Cheapest uninsured option (Warensendung, Päckchen) or null. */
  cheap: DhlTier | null
  /** Cheapest DHL Paket (tracking, insured) or null. */
  insured: DhlTier | null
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

export function tierById(id: string | null): DhlTier | null {
  return DHL_TIERS.find((t) => t.id === id) ?? null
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
): DhlTier | null {
  if (choice === NO_TIER) return null
  if (choice) return tierById(choice)
  return estimate ? estimate[kind] : null
}
