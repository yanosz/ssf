import { boxSizeFor, type Dimensions } from './boxSize'
import { DHL_TIERS, type DhlTier } from './dhlPrices'

/** True when a box (length >= width >= height) and weight fit into the tier. */
export function fitsTier(box: Dimensions, weightKg: number, tier: DhlTier): boolean {
  const [maxL, maxW, maxH] = tier.maxCm
  return (
    weightKg <= tier.maxKg && box.lengthCm <= maxL && box.widthCm <= maxW && box.heightCm <= maxH
  )
}

/** Cheapest DHL tier the box and weight fit into; null when nothing fits (pickup only). */
export function dhlTierFor(box: Dimensions, weightKg: number): DhlTier | null {
  return DHL_TIERS.find((tier) => fitsTier(box, weightKg, tier)) ?? null
}

export interface ShippingEstimate {
  box: Dimensions
  tier: DhlTier | null
}

/**
 * Shipping estimate for an item (Id 8): box = item + padding, mapped to the cheapest DHL tier.
 * Returns null when size or weight are unknown; then I pick a tier by hand.
 */
export function estimateShipping(
  item: { length: number; width: number; height: number } | null,
  weightKg: number | null
): ShippingEstimate | null {
  if (!item || weightKg === null || !(weightKg > 0)) return null
  try {
    const box = boxSizeFor({ lengthCm: item.length, widthCm: item.width, heightCm: item.height })
    return { box, tier: dhlTierFor(box, weightKg) }
  } catch {
    return null
  }
}

export function tierById(id: string | null): DhlTier | null {
  return DHL_TIERS.find((t) => t.id === id) ?? null
}
