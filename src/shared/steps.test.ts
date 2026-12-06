import { describe, expect, it } from 'vitest'
import { STEPS, stepBlockedBy, stepMissing, stepsFor } from './steps'
import type { Offer } from './types'

/** Everything filled in, as the saw offer was. */
const complete = {
  platform: 'ebay',
  pictureIds: ['a'],
  title: 'Workzone Pendelhub-Stichsäge',
  ebayCategory: { id: '42', path: 'Sägen' },
  conditionId: '3000',
  format: 'auction',
  startPriceEur: 10,
  buyNowPriceEur: null
} as Pick<
  Offer,
  | 'platform'
  | 'pictureIds'
  | 'title'
  | 'ebayCategory'
  | 'conditionId'
  | 'format'
  | 'startPriceEur'
  | 'buyNowPriceEur'
>
const index = (key: string): number => STEPS.findIndex((s) => s.key === key)

describe('stepMissing', () => {
  it('names what each step needs before Weiter, nothing for the last ones', () => {
    expect(STEPS.map((s) => stepMissing(s.key, complete))).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
      null
    ])
    expect(stepMissing('pictures', { ...complete, pictureIds: [] })).toBe('Bilder auswählen')
    expect(stepMissing('item', { ...complete, title: '  ' })).toBe('einen Titel eintragen')
    expect(stepMissing('details', { ...complete, ebayCategory: null })).toBe(
      'eine eBay-Kategorie wählen'
    )
    expect(stepMissing('condition', { ...complete, conditionId: null })).toBe('den Zustand wählen')
    expect(stepMissing('price', { ...complete, startPriceEur: null })).toBe('einen Preis eintragen')
    // a fixed price needs the Sofort-Kaufen price, not the minimum (Id 34)
    expect(stepMissing('price', { ...complete, format: 'fixedPrice' })).toBe(
      'einen Preis eintragen'
    )
    expect(
      stepMissing('price', { ...complete, format: 'fixedPrice', buyNowPriceEur: 8 })
    ).toBeNull()
  })
})

describe('stepBlockedBy', () => {
  it('lets a complete offer jump to every step', () => {
    expect(STEPS.map((_, i) => stepBlockedBy(i, complete))).toEqual(STEPS.map(() => null))
  })
  it('blocks the steps behind the first gap and says which one', () => {
    const noCondition = { ...complete, conditionId: null }
    expect(stepBlockedBy(index('condition'), noCondition)).toBeNull()
    expect(stepBlockedBy(index('price'), noCondition)).toBe(
      'Erst im Schritt „Zustand“ den Zustand wählen'
    )
    expect(stepBlockedBy(index('summary'), noCondition)).toBe(
      'Erst im Schritt „Zustand“ den Zustand wählen'
    )
    const fresh = { ...complete, pictureIds: [], title: '', conditionId: null }
    expect(stepBlockedBy(index('pictures'), fresh)).toBeNull()
    expect(stepBlockedBy(index('item'), fresh)).toBe('Erst im Schritt „Bilder“ Bilder auswählen')
  })
})

describe('the wizard of a Kleinanzeigen offer (Id 39)', () => {
  const ad = { ...complete, platform: 'kleinanzeigen', ebayCategory: null } as typeof complete
  it('leaves out eBay category and shipping', () => {
    expect(stepsFor('kleinanzeigen').map((s) => s.label)).toEqual([
      'Bilder',
      'Artikel',
      'Zustand',
      'Preis',
      'Zusammenfassung'
    ])
    expect(stepsFor('ebay')).toBe(STEPS)
    // an offer file from before the views has no platform: an eBay offer
    expect(stepsFor(undefined)).toBe(STEPS)
  })
  it('needs no eBay category and no price to reach the Zusammenfassung', () => {
    const noPrice = { ...ad, startPriceEur: null }
    expect(stepsFor('kleinanzeigen').map((_, i) => stepBlockedBy(i, noPrice))).toEqual([
      null,
      null,
      null,
      null,
      null
    ])
    expect(stepBlockedBy(3, { ...ad, conditionId: null })).toBe(
      'Erst im Schritt „Zustand“ den Zustand wählen'
    )
  })
})

describe('the wizard of a finn.no offer (Id 40)', () => {
  const ad = {
    ...complete,
    platform: 'finn',
    ebayCategory: null,
    conditionId: '3',
    startPriceEur: null,
    finnHandover: 'pickup',
    finnPackageSize: null,
    priceProposalNok: null
  } as const
  it('takes the short way with Norwegian names', () => {
    expect(stepsFor('finn').map((s) => [s.key, s.label])).toEqual([
      ['pictures', 'Bilder'],
      ['item', 'Artikkel'],
      ['condition', 'Tilstand'],
      ['price', 'Pris'],
      ['summary', 'Oppsummering']
    ])
  })
  it('needs no price to reach the Oppsummering', () => {
    expect(stepsFor('finn').map((_, i) => stepBlockedBy(i, ad))).toEqual([
      null,
      null,
      null,
      null,
      null
    ])
  })
  it('says what is missing in Norwegian', () => {
    expect(stepMissing('pictures', { ...ad, pictureIds: [] })).toBe('velg bilder')
    expect(stepMissing('item', { ...ad, title: ' ' })).toBe('skriv inn en tittel')
    expect(stepMissing('condition', { ...ad, conditionId: null })).toBe('velg tilstanden')
    expect(stepBlockedBy(3, { ...ad, conditionId: null })).toBe(
      'Først i trinnet «Tilstand»: velg tilstanden'
    )
    expect(stepBlockedBy(1, { ...ad, pictureIds: [] })).toBe(
      'Først i trinnet «Bilder»: velg bilder'
    )
  })
  it('needs a package size for Fiks ferdig, mine or the proposed one', () => {
    const fiks = { ...ad, finnHandover: 'fiksFerdig' } as const
    expect(stepMissing('price', fiks)).toBe('velg pakkestørrelse for Fiks ferdig')
    expect(stepBlockedBy(4, fiks)).toBe(
      'Først i trinnet «Pris»: velg pakkestørrelse for Fiks ferdig'
    )
    expect(stepMissing('price', { ...fiks, finnPackageSize: 'medium' })).toBeNull()
    const proposal = {
      marketValueNok: 300,
      packageSize: 'liten',
      reasoning: '',
      createdAt: '2026-12-06T10:00:00.000Z'
    } as const
    expect(stepMissing('price', { ...fiks, priceProposalNok: proposal })).toBeNull()
  })
})
