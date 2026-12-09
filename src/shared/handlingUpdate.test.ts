import { describe, expect, it } from 'vitest'
import { handlingCandidates, handlingRow, handlingToAsk, type HandlingTime } from './handlingUpdate'
import type { Offer } from './types'

const offer = (change: Partial<Offer>): Offer =>
  ({
    id: 'a',
    platform: 'ebay',
    status: 'live',
    format: 'fixedPrice',
    ebay: { itemId: '1' },
    dimensionsCm: { length: 20, width: 15, height: 10 },
    weightKg: 1,
    shippingCheapTierId: null,
    shippingInsuredTierId: null,
    shippingHermesTierId: null,
    shipByDate: null,
    ...change
  }) as Offer

describe('handlingCandidates', () => {
  it('lists running fixed-price listings on eBay that ship', () => {
    expect(handlingCandidates([offer({})])).toHaveLength(1)
  })
  it('leaves out auctions, listings that do not run, and pickup only', () => {
    const none = { shippingCheapTierId: 'none', shippingInsuredTierId: 'none' }
    expect(
      handlingCandidates([
        offer({ format: 'auction' }),
        offer({ status: 'scheduled' }),
        offer({ status: 'sold' }),
        offer({ status: 'ended' }),
        offer({ status: 'draft' }),
        offer({ platform: 'kleinanzeigen' }),
        offer({ ...none, shippingHermesTierId: 'none' }),
        offer({ ebay: { itemId: null } as Offer['ebay'] })
      ])
    ).toEqual([])
  })
})

describe('handlingToAsk', () => {
  const now = new Date('2026-12-09T13:00:00Z')
  const scheduled = (scheduledFor: string | null): Offer =>
    offer({ status: 'scheduled', ebay: { itemId: '1', scheduledFor } as Offer['ebay'] })

  it('asks about the listed ones and about scheduled ones eBay has started by now', () => {
    expect(handlingToAsk([offer({}), scheduled('2026-12-09T12:00:00.000Z')], now)).toHaveLength(2)
  })
  it('does not ask about a scheduled one whose start is still ahead, or about an auction', () => {
    expect(
      handlingToAsk(
        [
          scheduled('2026-12-20T12:00:00.000Z'),
          scheduled(null),
          offer({ format: 'auction' }),
          offer({ status: 'sold' })
        ],
        now
      )
    ).toEqual([])
  })
})

describe('handlingRow', () => {
  // Wed 2026-12-09
  const now = new Date(2026, 11, 9, 14, 0)
  const ebayHas = (days: number | null): HandlingTime => ({
    days,
    error: days === null ? 'x' : null
  })

  it("proposes the business days from today to the offer's own day", () => {
    // listed for Mon 2026-12-28 with 15 days; today 13 business days remain -> 15 again
    expect(handlingRow({ shipByDate: '2026-12-28' }, ebayHas(15), null, now)).toEqual({
      day: '2026-12-28',
      current: 15,
      proposed: 15,
      state: 'same'
    })
    // Fri 2026-12-11: 2 business days instead of the 10 eBay still has
    expect(handlingRow({ shipByDate: '2026-12-11' }, ebayHas(10), null, now)).toEqual({
      day: '2026-12-11',
      current: 10,
      proposed: 2,
      state: 'change'
    })
  })
  it('counts to the day picked for all rows instead', () => {
    const row = handlingRow({ shipByDate: '2026-12-28' }, ebayHas(15), '2026-12-10', now)
    expect(row).toEqual({ day: '2026-12-10', current: 15, proposed: 1, state: 'change' })
  })
  it('proposes a longer time as well', () => {
    expect(handlingRow({ shipByDate: '2026-12-10' }, ebayHas(1), '2026-12-16', now).proposed).toBe(
      5
    )
  })
  it('has no proposal without a day, for a passed day, and beyond 30 business days', () => {
    expect(handlingRow({ shipByDate: null }, ebayHas(3), null, now).state).toBe('noDay')
    const passed = handlingRow({ shipByDate: '2026-12-08' }, ebayHas(3), null, now)
    expect(passed).toEqual({ day: '2026-12-08', current: 3, proposed: null, state: 'dayPassed' })
    expect(handlingRow({ shipByDate: '2027-03-01' }, ebayHas(3), null, now).state).toBe('tooFar')
  })
  it('a passed own day is healed by a picked one; today counts as not passed', () => {
    expect(handlingRow({ shipByDate: '2026-12-08' }, ebayHas(3), '2026-12-09', now)).toEqual({
      day: '2026-12-09',
      current: 3,
      proposed: 0,
      state: 'change'
    })
  })
  it('does not offer a change when eBay did not name its time', () => {
    expect(handlingRow({ shipByDate: '2026-12-11' }, ebayHas(null), null, now).state).toBe(
      'unknown'
    )
    expect(handlingRow({ shipByDate: '2026-12-11' }, undefined, null, now).state).toBe('unknown')
  })
})
