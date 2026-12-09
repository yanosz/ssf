import type { OfferStatus } from '../types'
import type { TradingResponse } from './xml'

/**
 * Trading API error 17, "Artikel kann nicht aufgerufen werden": the listing was removed (e.g.
 * deleted by hand in Seller Hub) or belongs to another seller. GetItem answers it for a scheduled
 * listing deleted on ebay.de (production, 2026-12-03); a listing that ended normally or sold
 * answers Success with ListingStatus Completed instead.
 */
const ITEM_NOT_ACCESSIBLE = '17'

/** How many relists in a row the start refresh follows; the next start goes on from there. */
export const MAX_RELISTS = 5

/** eBay says the offer's listing no longer exists (Id 9). Never true for an ended or sold one. */
export function listingGone(response: TradingResponse): boolean {
  return (
    response.ack === 'Failure' &&
    response.errors.some((e) => e.severity === 'Error' && e.code === ITEM_NOT_ACCESSIBLE)
  )
}

/**
 * The offer's status after GetItem (ListingStatus, QuantitySold, StartTime) on its own listing
 * (Id 9). Any other failure keeps the status: the next start asks again. An ended offer stays
 * ended: its listing can only come back as a new one, which GetItem names as RelistedItemID
 * (`relistedItemId`); and eBay does not keep ended listings forever, which is no deletion.
 */
export function statusFromGetItem(
  current: OfferStatus,
  item: TradingResponse,
  now: Date
): OfferStatus {
  if (current === 'ended') return current
  if (listingGone(item)) return 'deleted'
  if (item.ack === 'Failure') return current
  const listingStatus = item.get('ListingStatus')
  const sold = Number(item.get('QuantitySold') ?? '0') > 0
  const started = item.get('StartTime')
  if (listingStatus === 'Completed' || listingStatus === 'Ended') return sold ? 'sold' : 'ended'
  if (listingStatus === 'Active' && started && new Date(started) <= now) return 'live'
  return current
}

/**
 * The listing that took the place of this ended one (ListingDetails.RelistedItemID): relisted by
 * hand on ebay.de, possibly at another price or format (Id 9). Null when there is none.
 */
export function relistedItemId(item: TradingResponse): string | null {
  if (item.ack === 'Failure') return null
  return item.get('RelistedItemID') || null
}

/**
 * The status of an offer that follows its listing to the relisted one, from GetItem on that
 * one, by the rules of `statusFromGetItem`; before its start it counts as scheduled. Null when
 * eBay could not be asked about it: the offer stays as it is until the next start.
 */
export function relistedStatus(item: TradingResponse, now: Date): OfferStatus | null {
  if (item.ack === 'Failure' && !listingGone(item)) return null
  return statusFromGetItem('scheduled', item, now)
}
