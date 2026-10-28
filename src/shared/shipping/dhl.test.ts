import { describe, expect, it } from 'vitest'
import { dhlTierFor, estimateShipping, fitsTier } from './dhl'
import { DHL_TIERS } from './dhlPrices'

describe('DHL tiers', () => {
  it('are ordered cheapest first', () => {
    const prices = DHL_TIERS.map((t) => t.priceEur)
    expect([...prices].sort((a, b) => a - b)).toEqual(prices)
  })
  it('fitsTier checks weight and every dimension', () => {
    const paeckchenS = DHL_TIERS[0]
    expect(fitsTier({ lengthCm: 35, widthCm: 25, heightCm: 10 }, 2, paeckchenS)).toBe(true)
    expect(fitsTier({ lengthCm: 36, widthCm: 25, heightCm: 10 }, 2, paeckchenS)).toBe(false)
    expect(fitsTier({ lengthCm: 35, widthCm: 25, heightCm: 10 }, 2.1, paeckchenS)).toBe(false)
  })
  it('picks the cheapest fitting tier', () => {
    expect(dhlTierFor({ lengthCm: 30, widthCm: 20, heightCm: 8 }, 1)?.id).toBe('paeckchen-s')
    expect(dhlTierFor({ lengthCm: 50, widthCm: 30, heightCm: 15 }, 1.5)?.id).toBe('paeckchen-m')
    expect(dhlTierFor({ lengthCm: 50, widthCm: 30, heightCm: 15 }, 4)?.id).toBe('paket-5')
    expect(dhlTierFor({ lengthCm: 100, widthCm: 50, heightCm: 50 }, 25)?.id).toBe('paket-31')
    expect(dhlTierFor({ lengthCm: 130, widthCm: 50, heightCm: 50 }, 5)).toBeNull()
    expect(dhlTierFor({ lengthCm: 50, widthCm: 30, heightCm: 15 }, 40)).toBeNull()
  })
})

describe('estimateShipping', () => {
  it('pads the item to a box and maps it', () => {
    // the speed skating suit: 40 x 30 x 6 cm, 0.6 kg -> box 50 x 40 x 16 -> Paket 5 kg
    const estimate = estimateShipping({ length: 40, width: 30, height: 6 }, 0.6)
    expect(estimate?.box).toEqual({ lengthCm: 50, widthCm: 40, heightCm: 16 })
    expect(estimate?.tier?.id).toBe('paket-5')
  })
  it('returns null without size or weight', () => {
    expect(estimateShipping(null, 1)).toBeNull()
    expect(estimateShipping({ length: 10, width: 10, height: 10 }, null)).toBeNull()
    expect(estimateShipping({ length: 0, width: 10, height: 10 }, 1)).toBeNull()
  })
})
