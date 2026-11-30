import { describe, expect, it } from 'vitest'
import { listingProblems, minBuyNow, scheduledStart } from './listingChecks'
import { originalPicture } from './pictureVariant'
import { isoDate, parseIsoDate } from './shipping/handling'
import type { Offer } from './types'

const ready = {
  pictureIds: ['a'],
  title: 'Skylar Anzug',
  ebayCategory: { id: '1', path: 'x' },
  conditionId: '3000',
  startPriceEur: 20,
  buyNowPriceEur: 50
} as unknown as Offer

describe('listingProblems', () => {
  it('is empty for a complete offer', () => {
    expect(listingProblems(ready)).toEqual([])
  })
  it('names every gap in German', () => {
    const problems = listingProblems({
      ...ready,
      pictureIds: [],
      title: '',
      ebayCategory: null,
      conditionId: null,
      startPriceEur: null
    })
    expect(problems).toHaveLength(5)
    expect(problems[0]).toBe('Keine Bilder ausgewählt.')
  })
  it('counts the pictures that would go to eBay, not the ones selected', () => {
    const pictureIds = Array.from({ length: 30 }, (_, i) => `p${i}`)
    expect(listingProblems({ ...ready, pictureIds })).toEqual([
      '30 Bilder; eBay nimmt höchstens 24. Nimm oben im Bildersatz welche heraus.'
    ])
    expect(listingProblems({ ...ready, pictureIds: pictureIds.slice(0, 24) })).toEqual([])
    // a proposed set that joined pictures of the same part fits
    const pictures = pictureIds.slice(0, 20).map(originalPicture)
    const ebaySet = { basedOn: [...pictureIds].sort(), pictures, leftOut: [], use: true }
    expect(listingProblems({ ...ready, pictureIds, ebaySet })).toEqual([])
    expect(
      listingProblems({ ...ready, pictureIds, ebaySet: { ...ebaySet, use: false } })
    ).toHaveLength(1)
  })
  it("names required specifics eBay's category list has and the offer lacks", () => {
    const requiredAspects = { categoryId: '1', names: ['Marke', 'Produktart'] }
    const aspects = [
      { name: 'Marke', value: 'Adobe' },
      { name: 'Produktart', value: '' }
    ]
    expect(listingProblems({ ...ready, aspects, requiredAspects })).toEqual([
      'Pflichtmerkmal „Produktart“ fehlt (Schritt Kategorie & Merkmale).'
    ])
    expect(
      listingProblems({
        ...ready,
        aspects: [{ name: 'produktart', value: 'DTP' }],
        requiredAspects
      })
    ).toEqual(['Pflichtmerkmal „Marke“ fehlt (Schritt Kategorie & Merkmale).'])
    // without a list, or with the list of another category, eBay's own check has to do
    expect(listingProblems({ ...ready, aspects })).toEqual([])
    expect(
      listingProblems({
        ...ready,
        aspects,
        requiredAspects: { ...requiredAspects, categoryId: '2' }
      })
    ).toEqual([])
  })
  it('enforces the Sofort-Kaufen rule', () => {
    expect(listingProblems({ ...ready, buyNowPriceEur: 25 })).toEqual([
      'Sofort-Kaufen muss mindestens 26 € sein.'
    ])
    expect(listingProblems({ ...ready, buyNowPriceEur: 26 })).toEqual([])
    expect(listingProblems({ ...ready, buyNowPriceEur: 25, bestOffer: true })).toEqual([])
  })
})

describe('scheduledStart / minBuyNow', () => {
  it('schedules 21 days ahead and rounds the minimum up', () => {
    expect(isoDate(scheduledStart(parseIsoDate('2026-10-28')))).toBe('2026-11-18')
    expect(minBuyNow(20)).toBe(26)
    expect(minBuyNow(9)).toBe(12)
  })
})
