import { describe, expect, it } from 'vitest'
import {
  NO_TIER,
  SHIPPING_TIERS,
  cheapestTier,
  estimateShipping,
  fitsTier,
  listingShipping,
  PARCEL_LINE,
  resolveTier,
  slotTiers,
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
    // the speed skating suit: 40 x 30 x 6 cm, 0.6 kg -> box 50 x 40 x 16 -> no cheap tier,
    // DHL Paket 5 kg (7,69) and Hermes M (6,99)
    const estimate = estimateShipping({ length: 40, width: 30, height: 6 }, 0.6)
    expect(estimate?.box).toEqual({ lengthCm: 50, widthCm: 40, heightCm: 16 })
    expect(estimate?.envelope).toEqual({ lengthCm: 42, widthCm: 32, heightCm: 8 })
    expect(estimate?.cheap).toBeNull()
    expect(estimate?.dhl?.id).toBe('paket-5')
    expect(estimate?.hermes?.id).toBe('hermes-m')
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
    expect(resolveTier(null, null, 'dhl')).toBeNull()
    expect(resolveTier(undefined, estimate, 'hermes')?.id).toBe('hermes-s')
  })
})

describe('listingShipping', () => {
  const saw = { dimensionsCm: { length: 45, width: 20, height: 15 }, weightKg: 8 }
  const book = { dimensionsCm: { length: 25, width: 18, height: 2 }, weightKg: 0.4 }
  const auto = { shippingCheapTierId: null, shippingInsuredTierId: null }
  const listed = (
    offer: Parameters<typeof listingShipping>[0]
  ): { kind: string; name: string; service: string; eur: number; tiers: string[] }[] =>
    listingShipping(offer).options.map((o) => ({
      kind: o.kind,
      name: o.name,
      service: o.ebayService,
      eur: o.priceEur,
      tiers: o.tiers.map((t) => t.id)
    }))

  it('lists the DHL and the Hermes parcel as one Paketversand at the lower price', () => {
    // box 55 x 30 x 25 cm, 8 kg: no low-cost option, DHL Paket 10 kg 10,49, Hermes M 6,99
    expect(listed({ ...saw, ...auto })).toEqual([
      {
        kind: 'parcel',
        name: 'Paketversand',
        service: 'DE_Paket',
        eur: 6.99,
        tiers: ['paket-10', 'hermes-m']
      }
    ])
    expect(listingShipping({ ...saw, ...auto }).descriptionLine).toBe(PARCEL_LINE)
    // DHL the cheaper one
    expect(
      listed({ ...saw, ...auto, shippingHermesTierId: 'hermes-l' }).map((o) => [o.service, o.eur])
    ).toEqual([['DE_Paket', 10.49]])
  })
  it('puts the low-cost option first under its own name', () => {
    expect(listed({ ...book, ...auto }).map((o) => [o.name, o.service, o.eur])).toEqual([
      ['Warensendung bis 1 kg', 'DE_DPBuecherWarensendung', 2.7],
      ['Paketversand', 'DE_Paket', 5.79]
    ])
  })
  it('names no carrier also when only one parcel fits or is chosen', () => {
    for (const choice of [
      { shippingHermesTierId: NO_TIER },
      { shippingInsuredTierId: NO_TIER, shippingHermesTierId: null }
    ]) {
      const shipping = listingShipping({ ...saw, ...auto, ...choice })
      expect(shipping.options.map((o) => [o.kind, o.ebayService])).toEqual([['parcel', 'DE_Paket']])
      expect(shipping.descriptionLine).toBe(PARCEL_LINE)
    }
    expect(
      listed({ ...saw, ...auto, shippingHermesTierId: NO_TIER }).map((o) => [o.eur, o.tiers])
    ).toEqual([[10.49, ['paket-10']]])
  })
  it('follows my choices per slot', () => {
    expect(
      listed({
        ...saw,
        shippingCheapTierId: NO_TIER,
        shippingInsuredTierId: 'paket-20',
        shippingHermesTierId: 'hermes-l'
      }).map((o) => [o.name, o.eur, o.tiers])
    ).toEqual([['Paketversand', 10.99, ['paket-20', 'hermes-l']]])
  })
  it('counts a tier once, also when an older offer names a Hermes tier in the DHL slot', () => {
    expect(
      listed({ ...saw, shippingCheapTierId: null, shippingInsuredTierId: 'hermes-m' }).map(
        (o) => o.tiers
      )
    ).toEqual([['hermes-m']])
  })
  it('does not count the Hermes Päckchen for the parcel when it is the low-cost option', () => {
    // box 25 x 20 x 12 cm, 4 kg: too heavy for Warensendung and DHL Päckchen
    const small = { dimensionsCm: { length: 15, width: 10, height: 2 }, weightKg: 4 }
    expect(listed({ ...small, ...auto }).map((o) => [o.name, o.eur, o.tiers])).toEqual([
      ['Hermes Päckchen', 5.19, ['hermes-paeckchen']],
      ['Paketversand', 5.79, ['paket-5', 'hermes-s']]
    ])
    expect(
      listed({ ...small, ...auto, shippingHermesTierId: 'hermes-paeckchen' }).map((o) => [
        o.name,
        o.service,
        o.eur,
        o.tiers
      ])
    ).toEqual([
      ['Hermes Päckchen', 'DE_HermesPackchen', 5.19, ['hermes-paeckchen']],
      ['Paketversand', 'DE_Paket', 7.69, ['paket-5']]
    ])
  })
  it('counts the Hermes Päckchen for the parcel when another tier is the low-cost one', () => {
    // at the same price the low-cost option stays first
    expect(
      listed({
        ...book,
        shippingCheapTierId: 'paeckchen-m',
        shippingInsuredTierId: null,
        shippingHermesTierId: 'hermes-paeckchen'
      }).map((o) => [o.name, o.eur, o.tiers])
    ).toEqual([
      ['DHL Päckchen M', 5.19, ['paeckchen-m']],
      ['Paketversand', 5.19, ['paket-2', 'hermes-paeckchen']]
    ])
  })
  it('has no line without a parcel', () => {
    const shipping = listingShipping({
      ...book,
      shippingCheapTierId: null,
      shippingInsuredTierId: NO_TIER,
      shippingHermesTierId: NO_TIER
    })
    expect(shipping.options.map((o) => o.ebayService)).toEqual(['DE_DPBuecherWarensendung'])
    expect(shipping.descriptionLine).toBeNull()
  })
  it('is empty without sizes and without choices', () => {
    expect(listingShipping({ dimensionsCm: null, weightKg: null, ...auto })).toEqual({
      options: [],
      descriptionLine: null
    })
  })
  it("keeps Jan's wording of the line", () => {
    expect(PARCEL_LINE).toBe(
      'Das Paket wird je nach Verfügbarkeit mit DHL oder Hermes gesendet. Versand an Packstation nur nach Absprache.'
    )
  })
})

describe('slotTiers', () => {
  it('covers every tier; only the Hermes Päckchen sits in two slots', () => {
    const ids = (['cheap', 'dhl', 'hermes'] as const).map((slot) =>
      slotTiers(slot).map((t) => t.id)
    )
    expect(ids[1].every((id) => id.startsWith('paket-'))).toBe(true)
    expect(ids[2]).toEqual(['hermes-paeckchen', 'hermes-s', 'hermes-m', 'hermes-l', 'hermes-xl'])
    expect(ids[0]).toContain('hermes-paeckchen')
    expect(new Set(ids.flat()).size).toBe(SHIPPING_TIERS.length)
    expect(ids.flat()).toHaveLength(SHIPPING_TIERS.length + 1)
  })
  it('keeps a Hermes Paket as the automatic Hermes choice when the Päckchen fits', () => {
    const estimate = estimateShipping({ length: 15, width: 10, height: 2 }, 4)!
    expect(estimate.cheap?.id).toBe('hermes-paeckchen')
    expect(estimate.hermes?.id).toBe('hermes-s')
  })
})
