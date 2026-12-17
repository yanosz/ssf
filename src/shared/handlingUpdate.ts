import { listingShipping } from './shipping/dhl'
import { handlingDaysFor, parseIsoDate, shipByPassed } from './shipping/handling'
import type { Offer } from './types'

/**
 * Bearbeitungszeiten (Id 41): the handling time of a fixed-price listing counts from the day of
 * any later sale, so it goes stale while the listing runs. The page lists the running ones with
 * the time eBay has and the one that fits my post-office day now.
 */

/** What eBay says about one listing's handling time; without `days` the reason is in `error`. */
export interface HandlingTime {
  days: number | null
  error: string | null
}

/** Answer of the main process when the page opens. `error`: eBay could not be asked at all. */
export interface HandlingTimesRead {
  /** All offers, with the status eBay named for the listed ones (sold, ended, deleted). */
  offers: Offer[]
  /** By offer id, for the offers of `handlingCandidates`. */
  times: Record<string, HandlingTime>
  error: string | null
}

/**
 * Answer to one change: the offer as it is afterwards, and why eBay still has the old time if it
 * does. The offer can have changed without success: a listing that sold or ended meanwhile.
 */
export interface HandlingChange {
  offer: Offer
  error: string | null
}

/**
 * An eBay offer sold at a fixed price with shipping: the kind whose handling time goes stale. An
 * auction sells at its end, for which its handling time was set; pickup only has none that
 * matters.
 */
export function shipsAtFixedPrice(offer: Offer): boolean {
  return (
    offer.platform === 'ebay' &&
    offer.format === 'fixedPrice' &&
    offer.ebay.itemId !== null &&
    listingShipping(offer).options.length > 0
  )
}

/** The offers the page lists: those of `shipsAtFixedPrice` that run on ebay.de. */
export function handlingCandidates(offers: Offer[]): Offer[] {
  return offers.filter((o) => o.status === 'live' && shipsAtFixedPrice(o))
}

/**
 * The offers eBay is asked about when the page opens: the listed ones, and scheduled ones whose
 * start has come. eBay started those by itself (Id 9), which the app learns only on its own start.
 */
export function handlingToAsk(offers: Offer[], now: Date): Offer[] {
  return offers.filter(
    (o) =>
      shipsAtFixedPrice(o) &&
      (o.status === 'live' ||
        (o.status === 'scheduled' &&
          o.ebay.scheduledFor !== null &&
          new Date(o.ebay.scheduledFor) <= now))
  )
}

/**
 * What a row can do: "change" = a proposal that differs from what eBay has; "same" = eBay has
 * it already; else why there is no proposal.
 */
export type HandlingRowState = 'change' | 'same' | 'noDay' | 'dayPassed' | 'tooFar' | 'unknown'

export interface HandlingRow {
  /** The post-office day the proposal counts to: the one picked for all rows, else the offer's. */
  day: string | null
  /** The handling time eBay has now; null when eBay did not name it. */
  current: number | null
  /** By the rule of Id 26: business days from today to `day`, rounded up to an allowed value. */
  proposed: number | null
  state: HandlingRowState
}

export function handlingRow(
  offer: Pick<Offer, 'shipByDate'>,
  time: HandlingTime | undefined,
  pickedDay: string | null,
  now: Date
): HandlingRow {
  const day = pickedDay ?? offer.shipByDate
  const current = time?.days ?? null
  const row = (state: HandlingRowState, proposed: number | null = null): HandlingRow => ({
    day,
    current,
    proposed,
    state
  })
  if (!day) return row('noDay')
  if (shipByPassed(day, now)) return row('dayPassed')
  const proposed = handlingDaysFor(now, parseIsoDate(day))
  if (proposed === null) return row('tooFar')
  if (current === null) return row('unknown', proposed)
  return row(proposed === current ? 'same' : 'change', proposed)
}
