import { describe, expect, it } from 'vitest'
import { STEPS, stepBlockedBy, stepMissing } from './steps'
import type { Offer } from './types'

/** Everything filled in, as the saw offer was. */
const complete = {
  pictureIds: ['a'],
  title: 'Workzone Pendelhub-Stichsäge',
  ebayCategory: { id: '42', path: 'Sägen' },
  conditionId: '3000',
  format: 'auction',
  startPriceEur: 10,
  buyNowPriceEur: null
} as Pick<
  Offer,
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
