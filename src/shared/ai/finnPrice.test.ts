import { describe, expect, it } from 'vitest'
import { FINN_PACKAGE_SIZES } from '../finn'
import {
  FINN_PRICE_SYSTEM_PROMPT,
  NokPriceSchema,
  askingNok,
  finnPriceUserPrompt,
  nokProposal
} from './finnPrice'

describe('askingNok', () => {
  it('rounds to an amount people ask on FINN', () => {
    expect(askingNok(437)).toBe(450)
    expect(askingNok(1250)).toBe(1250)
    expect(askingNok(2460)).toBe(2500)
    expect(askingNok(12345)).toBe(12500)
    expect(askingNok(74)).toBe(70)
    expect(askingNok(3)).toBe(10)
  })
  it('gives 0 for no amount', () => {
    expect(askingNok(0)).toBe(0)
    expect(askingNok(-5)).toBe(0)
    expect(askingNok(Number.NaN)).toBe(0)
  })
})

describe('nokProposal', () => {
  it('stores whole NOK, the package size and the reasoning', () => {
    const answer = { marketValueNok: 449.5, packageSize: 'liten' as const, reasoning: ' Grunn. ' }
    expect(nokProposal(answer, '2026-12-06T10:00:00.000Z')).toEqual({
      marketValueNok: 450,
      packageSize: 'liten',
      reasoning: 'Grunn.',
      createdAt: '2026-12-06T10:00:00.000Z'
    })
  })
})

describe('NokPriceSchema', () => {
  it("takes FINN's package sizes or null, nothing else", () => {
    const ok = { marketValueNok: 450, packageSize: 'litenPluss', reasoning: 'r' }
    expect(NokPriceSchema.safeParse(ok).success).toBe(true)
    expect(NokPriceSchema.safeParse({ ...ok, packageSize: null }).success).toBe(true)
    expect(NokPriceSchema.safeParse({ ...ok, packageSize: 'huge' }).success).toBe(false)
  })
})

describe('the price prompt', () => {
  it('says there are no comps and lists every package size with its limits', () => {
    expect(FINN_PRICE_SYSTEM_PROMPT).toContain('Du har ingen sammenlignbare annonser')
    for (const p of FINN_PACKAGE_SIZES)
      expect(FINN_PRICE_SYSTEM_PROMPT).toContain(`- ${p.id} ("${p.label}")`)
    expect(FINN_PRICE_SYSTEM_PROMPT).toContain('høyst 5 kg, høyst 35 x 25 x 12 cm')
  })
  it('gives the thing, its condition, size and weight', () => {
    const offer = {
      identification: 'Hettegenser',
      title: 'Castore hettegenser str. XL',
      bullets: ['Størrelse: XL'],
      conditionText: ' Lite brukt ',
      dimensionsCm: { length: 35, width: 25, height: 5 },
      weightKg: 0.5
    }
    expect(finnPriceUserPrompt(offer, 'Som ny - Ikke synlig brukt')).toBe(`Vare: Hettegenser
Overskrift: Castore hettegenser str. XL
Detaljer:
- Størrelse: XL
Tilstand: Som ny - Ikke synlig brukt – Lite brukt
Anslåtte mål pakket: 35 x 25 x 5 cm
Anslått vekt: 0.5 kg`)
    const unknown = finnPriceUserPrompt(
      { ...offer, conditionText: '', dimensionsCm: null, weightKg: null },
      null
    )
    expect(unknown).toContain('Tilstand: ukjent\n')
    expect(unknown).toContain('Anslåtte mål pakket: ukjent\nAnslått vekt: ukjent')
  })
})
