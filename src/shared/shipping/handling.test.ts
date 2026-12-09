import { describe, expect, it } from 'vitest'
import {
  HANDLING_DAYS_ALLOWED,
  addBusinessDays,
  businessDaysBetween,
  expectedAuctionEnd,
  handlingDaysFor,
  isoDate,
  parseIsoDate,
  shipByPassed
} from './handling'

describe('isoDate / parseIsoDate', () => {
  it('round-trips a local date', () => {
    expect(isoDate(parseIsoDate('2026-11-07'))).toBe('2026-11-07')
  })
})

describe('businessDaysBetween', () => {
  it('counts Mon-Fri after the start up to the end', () => {
    // Fri 2026-11-06 -> Sat 2026-11-07: 0 business days; -> Mon 11-09: 1; -> Fri 11-13: 5
    const fri = parseIsoDate('2026-11-06')
    expect(businessDaysBetween(fri, parseIsoDate('2026-11-07'))).toBe(0)
    expect(businessDaysBetween(fri, parseIsoDate('2026-11-09'))).toBe(1)
    expect(businessDaysBetween(fri, parseIsoDate('2026-11-13'))).toBe(5)
    expect(businessDaysBetween(fri, parseIsoDate('2026-11-01'))).toBe(0)
  })
})

describe('addBusinessDays', () => {
  it('skips weekends; 0 is the day itself', () => {
    const fri = parseIsoDate('2026-11-06')
    expect(isoDate(addBusinessDays(fri, 0))).toBe('2026-11-06')
    expect(isoDate(addBusinessDays(fri, 1))).toBe('2026-11-09')
    expect(isoDate(addBusinessDays(fri, 5))).toBe('2026-11-13')
    expect(isoDate(addBusinessDays(parseIsoDate('2026-11-07'), 1))).toBe('2026-11-09')
  })
  it('is the day handlingDaysFor counted to, for a business day', () => {
    const wed = parseIsoDate('2026-12-09')
    expect(isoDate(addBusinessDays(wed, handlingDaysFor(wed, parseIsoDate('2026-12-11'))!))).toBe(
      '2026-12-11'
    )
  })
})

describe('a handling time set without a date (Id 41)', () => {
  it('is what handlingDaysFor counts to the day it stands for, on any day of the week', () => {
    // Wed, Fri, Sat, Sun
    for (const today of ['2026-12-09', '2026-12-11', '2026-12-12', '2026-12-13'].map(parseIsoDate))
      for (const days of HANDLING_DAYS_ALLOWED)
        expect(handlingDaysFor(today, addBusinessDays(today, days))).toBe(days)
  })
})

describe('handlingDaysFor', () => {
  it('rounds up to an allowed eBay value, null beyond 30', () => {
    const today = parseIsoDate('2026-11-06')
    expect(handlingDaysFor(today, parseIsoDate('2026-11-07'))).toBe(0)
    expect(handlingDaysFor(today, parseIsoDate('2026-11-09'))).toBe(1)
    expect(handlingDaysFor(today, parseIsoDate('2026-11-18'))).toBe(10) // 8 business days -> 10
    expect(handlingDaysFor(today, parseIsoDate('2026-12-18'))).toBe(30)
    expect(handlingDaysFor(today, parseIsoDate('2027-03-01'))).toBeNull()
  })
})

describe('expectedAuctionEnd', () => {
  it('adds the duration', () => {
    expect(isoDate(expectedAuctionEnd(parseIsoDate('2026-10-28'), 7))).toBe('2026-11-04')
  })
})

describe('shipByPassed', () => {
  const now = new Date(2026, 11, 20, 15, 30)

  it('is true only for a day before today', () => {
    expect(shipByPassed('2026-12-19', now)).toBe(true)
    expect(shipByPassed('2026-12-20', now)).toBe(false)
    expect(shipByPassed('2026-12-21', now)).toBe(false)
  })

  it('is false without a ship-by day', () => {
    expect(shipByPassed(null, now)).toBe(false)
  })
})
