import { describe, expect, it } from 'vitest'
import {
  canBeListed,
  listingProblems,
  minBuyNow,
  priceProblems,
  requiredPrice,
  scheduledStart,
  shipByProblem
} from './listingChecks'
import { originalPicture } from './pictureVariant'
import { isoDate, parseIsoDate } from './shipping/handling'
import type { Offer } from './types'

const ready = {
  pictureIds: ['a'],
  title: 'Skylar Anzug',
  ebayCategory: { id: '1', path: 'x' },
  conditionId: '3000',
  format: 'auction',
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
  it('enforces the Sofort-Kaufen rule of an auction', () => {
    expect(listingProblems({ ...ready, buyNowPriceEur: 25 })).toEqual([
      'Sofort-Kaufen muss mindestens 26 € sein.'
    ])
    expect(listingProblems({ ...ready, buyNowPriceEur: 26 })).toEqual([])
    expect(listingProblems({ ...ready, buyNowPriceEur: null })).toEqual([])
  })
  it('includes the price problems of a fixed-price offer', () => {
    expect(listingProblems({ ...ready, format: 'fixedPrice', buyNowPriceEur: null })).toEqual([
      'Kein Sofort-Kaufen-Preis.'
    ])
  })
})

describe('prices per format (Id 34)', () => {
  const auction = { format: 'auction', startPriceEur: 20, buyNowPriceEur: 50 } as const
  const fixed = { ...auction, format: 'fixedPrice' } as const
  it('an auction needs its start price, a fixed-price listing its price', () => {
    expect(requiredPrice(auction)).toBe(20)
    expect(requiredPrice(fixed)).toBe(50)
    expect(requiredPrice({ ...auction, startPriceEur: null })).toBeNull()
    expect(requiredPrice({ ...auction, startPriceEur: 0 })).toBeNull()
    expect(requiredPrice({ ...fixed, buyNowPriceEur: null })).toBeNull()
    expect(priceProblems({ ...auction, startPriceEur: null })).toEqual(['Kein Startpreis.'])
    expect(priceProblems({ ...fixed, buyNowPriceEur: null })).toEqual(['Kein Sofort-Kaufen-Preis.'])
  })
  it('the 30 % rule is an auction rule', () => {
    expect(priceProblems({ ...auction, buyNowPriceEur: 25 })).toHaveLength(1)
    expect(priceProblems({ ...fixed, buyNowPriceEur: 25 })).toEqual([])
    expect(priceProblems({ ...fixed, buyNowPriceEur: 21 })).toEqual([])
  })
  it('the minimum for Preisvorschläge is optional and must stay below the price', () => {
    const tooHigh = [
      'Der Mindestbetrag für Preisvorschläge muss unter dem Sofort-Kaufen-Preis liegen.'
    ]
    expect(priceProblems({ ...fixed, startPriceEur: null })).toEqual([])
    expect(priceProblems({ ...fixed, startPriceEur: 49 })).toEqual([])
    // eBay refuses a minimum at or above the price (error 22003)
    expect(priceProblems({ ...fixed, startPriceEur: 50 })).toEqual(tooHigh)
    expect(priceProblems({ ...fixed, startPriceEur: 60 })).toEqual(tooHigh)
    expect(priceProblems({ ...fixed, startPriceEur: 0 })).toEqual(tooHigh)
  })
})

describe('scheduledStart / minBuyNow', () => {
  it('schedules 21 days ahead and rounds the minimum up', () => {
    expect(isoDate(scheduledStart(parseIsoDate('2026-10-28')))).toBe('2026-11-18')
    expect(minBuyNow(20)).toBe(26)
    expect(minBuyNow(9)).toBe(12)
  })
})

describe('canBeListed', () => {
  it('is true while nothing of the offer is on eBay or planned there', () => {
    expect(canBeListed('draft')).toBe(true)
    expect(canBeListed('discarded')).toBe(true)
    // ended without a sale: I can list it again
    expect(canBeListed('ended')).toBe(true)
    // deleted by hand on ebay.de: I can create it again
    expect(canBeListed('deleted')).toBe(true)
  })

  it('is false for a planned, running or sold listing', () => {
    expect(canBeListed('scheduled')).toBe(false)
    expect(canBeListed('live')).toBe(false)
    expect(canBeListed('sold')).toBe(false)
  })
})

describe('ship-by day that has passed (Id 26)', () => {
  const now = new Date(2026, 11, 20, 9, 0)

  it('is a problem, named with the day', () => {
    expect(shipByProblem({ shipByDate: '2026-12-16' }, now)).toBe(
      'Der Versandtag (16.12.2026) ist vorbei. Bitte im Schritt Versand einen neuen Tag wählen.'
    )
    expect(listingProblems({ ...ready, shipByDate: '2026-12-16' }, now)).toEqual([
      'Der Versandtag (16.12.2026) ist vorbei. Bitte im Schritt Versand einen neuen Tag wählen.'
    ])
  })

  it('is none for today, a later day or no day', () => {
    expect(shipByProblem({ shipByDate: '2026-12-20' }, now)).toBeNull()
    expect(shipByProblem({ shipByDate: '2026-12-22' }, now)).toBeNull()
    expect(shipByProblem({ shipByDate: null }, now)).toBeNull()
    expect(listingProblems({ ...ready, shipByDate: '2026-12-22' }, now)).toEqual([])
  })
})
