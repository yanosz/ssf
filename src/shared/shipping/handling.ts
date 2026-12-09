/**
 * Ship-by date -> eBay handling time (Id 26). eBay's DispatchTimeMax counts business days
 * after payment; ebay.de allows these values (GeteBayDetails, 2026-10-28).
 */
export const HANDLING_DAYS_ALLOWED = [0, 1, 2, 3, 4, 5, 6, 7, 10, 15, 20, 30] as const

/** ISO date (YYYY-MM-DD) in local time. */
export function isoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date)
  result.setDate(result.getDate() + days)
  return result
}

/** Business days (Mon-Fri) strictly after `from` up to and including `to`; 0 if to <= from. */
export function businessDaysBetween(from: Date, to: Date): number {
  let count = 0
  const cursor = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate())
  while (cursor < end) {
    cursor.setDate(cursor.getDate() + 1)
    const day = cursor.getDay()
    if (day !== 0 && day !== 6) count++
  }
  return count
}

/**
 * The day `days` business days (Mon-Fri) after `from`: what a handling time promises for a sale
 * on `from`. 0 is the day itself.
 */
export function addBusinessDays(from: Date, days: number): Date {
  const cursor = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  for (let left = days; left > 0;) {
    cursor.setDate(cursor.getDate() + 1)
    if (cursor.getDay() !== 0 && cursor.getDay() !== 6) left--
  }
  return cursor
}

/**
 * The ship-by day lies before today. Counted from today it would give a handling time of 0, a
 * promise to ship on the day of payment that I did not make, so a passed day has to be picked
 * anew before a listing goes out (Id 26).
 */
export function shipByPassed(shipByDate: string | null, now: Date): boolean {
  if (!shipByDate) return false
  return parseIsoDate(shipByDate) < new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

/**
 * The eBay handling time to declare so that shipping on `shipBy` keeps the promise even for a
 * Sofort-Kaufen on the first day: business days from the earliest possible sale to the ship-by
 * date, rounded up to an allowed value. null when more than eBay's maximum of 30 would be needed.
 */
export function handlingDaysFor(earliestSale: Date, shipBy: Date): number | null {
  const needed = businessDaysBetween(earliestSale, shipBy)
  return HANDLING_DAYS_ALLOWED.find((v) => v >= needed) ?? null
}

/** Expected auction end if it starts now: now + duration days. */
export function expectedAuctionEnd(start: Date, durationDays: number): Date {
  return addDays(start, durationDays)
}
