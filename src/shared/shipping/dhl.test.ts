import { describe, expect, it } from 'vitest'
import { NO_TIER, cheapestTier, estimateShipping, fitsTier, resolveTier } from './dhl'
import { DHL_TIERS } from './dhlPrices'

const packed = (
  box: [number, number, number],
  env: [number, number, number]
): {
  box: { lengthCm: number; widthCm: number; heightCm: number }
  envelope: { lengthCm: number; widthCm: number; heightCm: number }
} => ({
  box: { lengthCm: box[0], widthCm: box[1], heightCm: box[2] },
  envelope: { lengthCm: env[0], widthCm: env[1], heightCm: env[2] }
})

describe('tiers', () => {
  it('are ordered cheapest first', () => {
    const prices = DHL_TIERS.map((t) => t.priceEur)
    expect([...prices].sort((a, b) => a - b)).toEqual(prices)
  })
  it('fitsTier checks weight and every dimension', () => {
    const paeckchenS = DHL_TIERS.find((t) => t.id === 'paeckchen-s')!
    expect(fitsTier({ lengthCm: 35, widthCm: 25, heightCm: 10 }, 2, paeckchenS)).toBe(true)
    expect(fitsTier({ lengthCm: 36, widthCm: 25, heightCm: 10 }, 2, paeckchenS)).toBe(false)
    expect(fitsTier({ lengthCm: 35, widthCm: 25, heightCm: 10 }, 2.1, paeckchenS)).toBe(false)
  })
  it('picks the cheapest fitting tier per kind, envelopes for Warensendung', () => {
    expect(cheapestTier(packed([30, 20, 12], [22, 12, 4]), 0.5, 'cheap')?.id).toBe('warensendung-1')
    expect(cheapestTier(packed([30, 20, 12], [22, 12, 4]), 1.5, 'cheap')?.id).toBe('warensendung-2')
    expect(cheapestTier(packed([30, 20, 10], [22, 12, 7]), 1, 'cheap')?.id).toBe('paeckchen-s')
    expect(cheapestTier(packed([50, 30, 15], [42, 22, 7]), 1.5, 'cheap')?.id).toBe('paeckchen-m')
    expect(cheapestTier(packed([50, 30, 15], [42, 22, 7]), 1.5, 'insured')?.id).toBe('paket-2')
    expect(cheapestTier(packed([50, 30, 15], [42, 22, 7]), 4, 'cheap')).toBeNull()
    expect(cheapestTier(packed([50, 30, 15], [42, 22, 7]), 4, 'insured')?.id).toBe('paket-5')
    expect(cheapestTier(packed([130, 50, 50], [122, 42, 42]), 5, 'insured')).toBeNull()
  })
})

describe('estimateShipping', () => {
  it('pads the item to a box and an envelope and maps both kinds', () => {
    // the speed skating suit: 40 x 30 x 6 cm, 0.6 kg -> box 50 x 40 x 16 -> no cheap tier, Paket 5 kg
    const estimate = estimateShipping({ length: 40, width: 30, height: 6 }, 0.6)
    expect(estimate?.box).toEqual({ lengthCm: 50, widthCm: 40, heightCm: 16 })
    expect(estimate?.envelope).toEqual({ lengthCm: 42, widthCm: 32, heightCm: 8 })
    expect(estimate?.cheap).toBeNull()
    expect(estimate?.insured?.id).toBe('paket-5')
  })
  it('finds a Warensendung for a flat light item', () => {
    // a book-sized item 25 x 18 x 2 cm, 0.4 kg -> envelope 27 x 20 x 4 -> Warensendung 1 kg
    expect(estimateShipping({ length: 25, width: 18, height: 2 }, 0.4)?.cheap?.id).toBe(
      'warensendung-1'
    )
  })
  it('returns null without size or weight', () => {
    expect(estimateShipping(null, 1)).toBeNull()
    expect(estimateShipping({ length: 10, width: 10, height: 10 }, null)).toBeNull()
  })
})

describe('resolveTier', () => {
  const estimate = estimateShipping({ length: 20, width: 15, height: 2 }, 0.3)!
  it('uses the estimate by default, my choice when set, nothing for none', () => {
    expect(resolveTier(null, estimate, 'cheap')?.id).toBe('warensendung-1')
    expect(resolveTier('paeckchen-m', estimate, 'cheap')?.id).toBe('paeckchen-m')
    expect(resolveTier(NO_TIER, estimate, 'cheap')).toBeNull()
    expect(resolveTier(null, null, 'insured')).toBeNull()
  })
})
