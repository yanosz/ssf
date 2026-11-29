import { describe, expect, it } from 'vitest'
import {
  NO_TIER,
  SHIPPING_TIERS,
  cheapestTier,
  estimateShipping,
  fitsTier,
  resolveTier,
  tierById
} from './dhl'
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
    expect(cheapestTier(packed([50, 30, 15], [42, 22, 7]), 4, 'insured')?.id).toBe('hermes-m')
    expect(cheapestTier(packed([130, 50, 50], [122, 42, 42]), 5, 'insured')).toBeNull()
  })
})

describe('Hermes', () => {
  const hermesM = SHIPPING_TIERS.find((t) => t.id === 'hermes-m')!
  it('measures by longest plus shortest side and carries up to 25 kg', () => {
    expect(fitsTier({ lengthCm: 60, widthCm: 40, heightCm: 20 }, 25, hermesM)).toBe(true)
    expect(fitsTier({ lengthCm: 61, widthCm: 40, heightCm: 20 }, 5, hermesM)).toBe(false)
    expect(fitsTier({ lengthCm: 60, widthCm: 40, heightCm: 20 }, 25.5, hermesM)).toBe(false)
  })
  it('is proposed whenever it is the cheapest, which grows with the weight', () => {
    // a circular saw in its box: 55 x 30 x 25 cm
    const saw = packed([55, 30, 25], [47, 22, 17])
    expect(cheapestTier(saw, 4, 'insured')?.id).toBe('hermes-m') // 6,99 vs 7,69
    expect(cheapestTier(saw, 8, 'insured')?.id).toBe('hermes-m') // 6,99 vs 10,49
    expect(cheapestTier(saw, 18, 'insured')?.id).toBe('hermes-m') // 6,99 vs 18,99
    // small and light: Hermes S 5,79 beats DHL Paket 2 kg 6,19
    expect(cheapestTier(packed([30, 20, 12], [22, 12, 4]), 1, 'insured')?.id).toBe('hermes-s')
    // where DHL is cheaper it stays: a long flat 2 kg parcel
    expect(cheapestTier(packed([60, 30, 15], [52, 22, 7]), 2, 'insured')?.id).toBe('paket-2')
    expect(cheapestTier(packed([100, 40, 20], [92, 32, 12]), 12, 'insured')?.id).toBe('hermes-l')
  })
  it('steps in where DHL has nothing', () => {
    // small but heavy: no DHL Päckchen above 2 kg
    expect(cheapestTier(packed([25, 20, 12], [17, 12, 4]), 4, 'cheap')?.id).toBe('hermes-paeckchen')
    // longer than a DHL Paket allows
    expect(cheapestTier(packed([130, 20, 15], [122, 12, 7]), 6, 'insured')?.id).toBe('hermes-xl')
    // too heavy for Hermes: DHL
    expect(cheapestTier(packed([55, 30, 25], [47, 22, 17]), 28, 'insured')?.id).toBe('paket-31')
  })
  it('can be chosen by hand like any tier', () => {
    expect(tierById('hermes-s')?.ebayService).toBe('DE_HERMES_PAKET_NAT_SMALL')
    expect(new Set(SHIPPING_TIERS.map((t) => t.id)).size).toBe(SHIPPING_TIERS.length)
  })
})

describe('estimateShipping', () => {
  it('pads the item to a box and an envelope and maps both kinds', () => {
    // the speed skating suit: 40 x 30 x 6 cm, 0.6 kg -> box 50 x 40 x 16 -> no cheap tier;
    // Hermes M (6,99) is cheaper than DHL Paket 5 kg (7,69)
    const estimate = estimateShipping({ length: 40, width: 30, height: 6 }, 0.6)
    expect(estimate?.box).toEqual({ lengthCm: 50, widthCm: 40, heightCm: 16 })
    expect(estimate?.envelope).toEqual({ lengthCm: 42, widthCm: 32, heightCm: 8 })
    expect(estimate?.cheap).toBeNull()
    expect(estimate?.insured?.id).toBe('hermes-m')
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
