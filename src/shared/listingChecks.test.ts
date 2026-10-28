import { describe, expect, it } from 'vitest'
import { listingProblems, minBuyNow, scheduledStart } from './listingChecks'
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
  it('enforces the Sofort-Kaufen rule', () => {
    expect(listingProblems({ ...ready, buyNowPriceEur: 25 })).toEqual([
      'Sofort-Kaufen muss mindestens 26 € sein.'
    ])
    expect(listingProblems({ ...ready, buyNowPriceEur: 26 })).toEqual([])
  })
})

describe('scheduledStart / minBuyNow', () => {
  it('schedules 21 days ahead and rounds the minimum up', () => {
    expect(isoDate(scheduledStart(parseIsoDate('2026-10-28')))).toBe('2026-11-18')
    expect(minBuyNow(20)).toBe(26)
    expect(minBuyNow(9)).toBe(12)
  })
})
