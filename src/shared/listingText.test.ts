import { describe, expect, it } from 'vitest'
import { PRIVATE_SALE_LINE, SCOPE_LINE, composeDescription, placeCondition } from './listingText'
import { NO_TIER, PARCEL_LINE } from './shipping/dhl'

/** Shipping fields: no sizes and no choices = pickup only. */
const pickupOnly = {
  dimensionsCm: null,
  weightKg: null,
  shippingCheapTierId: null,
  shippingInsuredTierId: null
}
/** Box 55 x 30 x 25 cm, 8 kg: DHL Paket 10 kg and Hermes M fit. */
const parcel = { ...pickupOnly, dimensionsCm: { length: 45, width: 20, height: 15 }, weightKg: 8 }

describe('composeDescription', () => {
  it('builds description, bullets, condition and the fixed lines, in this order', () => {
    const html = composeDescription({
      ...pickupOnly,
      bullets: ['Marke: Skylar', ' ', 'Größe: XL'],
      description: 'Einteiler, gebraucht.\n\nZweiter Absatz',
      conditionText: 'Kleiner Fleck am Ärmel <links>'
    })
    expect(html).toContain('<li>Marke: Skylar</li>\n<li>Größe: XL</li>')
    expect(html).toContain('<p>Einteiler, gebraucht.</p>\n<p>Zweiter Absatz</p>')
    expect(html).toContain('<p>Zustand: Kleiner Fleck am Ärmel &lt;links&gt;</p>')
    expect(html.endsWith(`<p>${SCOPE_LINE}</p>\n<p>${PRIVATE_SALE_LINE}</p>`)).toBe(true)
    const order = ['<p>Einteiler', '<ul>', '<p>Zustand:', `<p>${SCOPE_LINE}`, PRIVATE_SALE_LINE]
    const positions = order.map((part) => html.indexOf(part))
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    expect(positions[0]).toBe(0)
  })
  it('omits empty parts but always has the fixed lines', () => {
    const html = composeDescription({
      ...pickupOnly,
      bullets: [],
      description: '',
      conditionText: ''
    })
    expect(html).toBe(`<p>${SCOPE_LINE}</p>\n<p>${PRIVATE_SALE_LINE}</p>`)
  })
  it('ends with the private-sale disclaimer in its exact wording, exactly once', () => {
    const disclaimer = '<p>Der Artikel wird privat ohne Garantie oder Gewährleistung verkauft.</p>'
    for (const offer of [
      { ...pickupOnly, bullets: [], description: '', conditionText: '' },
      {
        ...parcel,
        bullets: ['Marke: Skylar'],
        description: 'Einteiler, gebraucht.',
        conditionText: 'Gut'
      }
    ]) {
      const html = composeDescription(offer)
      expect(html.endsWith(disclaimer)).toBe(true)
      expect(html.split(disclaimer)).toHaveLength(2)
    }
  })
})

describe('composeDescription: how the parcel goes (Id 8)', () => {
  const text = { bullets: ['Marke: Skylar'], description: 'Einteiler.', conditionText: '' }
  const fixed = `<p>${SCOPE_LINE}</p>\n<p>${PRIVATE_SALE_LINE}</p>`
  it('puts the parcel line between the scope and the private-sale line', () => {
    const withLine = `<p>${SCOPE_LINE}</p>\n<p>${PARCEL_LINE}</p>\n<p>${PRIVATE_SALE_LINE}</p>`
    expect(composeDescription({ ...text, ...parcel }).endsWith(withLine)).toBe(true)
    // also with one carrier only
    expect(
      composeDescription({ ...text, ...parcel, shippingHermesTierId: NO_TIER }).endsWith(withLine)
    ).toBe(true)
  })
  it('has no line without a parcel option', () => {
    expect(composeDescription({ ...text, ...pickupOnly }).endsWith(fixed)).toBe(true)
    const book = {
      ...pickupOnly,
      dimensionsCm: { length: 25, width: 18, height: 2 },
      weightKg: 0.4
    }
    const lowCostOnly = { shippingInsuredTierId: NO_TIER, shippingHermesTierId: NO_TIER }
    expect(composeDescription({ ...text, ...book, ...lowCostOnly }).endsWith(fixed)).toBe(true)
  })
})

describe('placeCondition', () => {
  const bullets = ['Marke: Joma', 'Größe: L', 'Zustand: gebraucht, selten getragen']
  it("puts my condition text in place of the draft's own Zustand bullet, without a paragraph", () => {
    expect(
      placeCondition({ bullets, conditionText: ' Selten getragen, kleiner Riss am Bein ' })
    ).toEqual({
      bullets: ['Marke: Joma', 'Größe: L', 'Zustand: Selten getragen, kleiner Riss am Bein'],
      paragraph: null
    })
  })
  it('keeps my text as a paragraph when no bullet names the condition', () => {
    expect(
      placeCondition({
        bullets: ['Marke: Joma', 'Zustand der Verpackung: gut'],
        conditionText: 'Gut'
      })
    ).toEqual({
      bullets: ['Marke: Joma', 'Zustand der Verpackung: gut'],
      paragraph: 'Zustand: Gut'
    })
  })
  it('leaves the bullets alone without a condition text', () => {
    expect(placeCondition({ bullets, conditionText: ' ' })).toEqual({ bullets, paragraph: null })
  })
  it('says it once even when the draft has several Zustand bullets', () => {
    expect(
      placeCondition({
        bullets: ['zustand : neu', 'Marke: Joma', 'Zustand: OVP'],
        conditionText: 'Neu'
      })
    ).toEqual({ bullets: ['Zustand: Neu', 'Marke: Joma'], paragraph: null })
  })
  it('says "Tilstand" in a Norwegian ad (finn.no, Id 40) and leaves a German bullet alone', () => {
    expect(
      placeCondition(
        {
          bullets: ['Merke: Castore', 'tilstand : brukt', 'Tilstand: pent'],
          conditionText: 'Lite brukt'
        },
        'nb'
      )
    ).toEqual({ bullets: ['Merke: Castore', 'Tilstand: Lite brukt'], paragraph: null })
    expect(
      placeCondition(
        { bullets: ['Merke: Castore', 'Zustand: gut'], conditionText: 'Lite brukt' },
        'nb'
      )
    ).toEqual({ bullets: ['Merke: Castore', 'Zustand: gut'], paragraph: 'Tilstand: Lite brukt' })
    expect(placeCondition({ bullets: ['Tilstand: pent'], conditionText: 'Gut' }, 'de')).toEqual({
      bullets: ['Tilstand: pent'],
      paragraph: 'Zustand: Gut'
    })
  })
})

describe('composeDescription with a Zustand bullet', () => {
  it('names the condition once, in my words', () => {
    const html = composeDescription({
      ...pickupOnly,
      bullets: ['Marke: Joma', 'Zustand: gebraucht, selten getragen'],
      description: 'Joma Triathlonanzug.',
      conditionText: 'Selten getragen\nNaht <offen>'
    })
    expect(html.match(/Zustand/g)).toHaveLength(1)
    expect(html).toContain('<li>Zustand: Selten getragen<br>Naht &lt;offen&gt;</li>')
    expect(html).not.toContain('<p>Zustand')
    expect(html).not.toContain('gebraucht, selten getragen')
  })
})
