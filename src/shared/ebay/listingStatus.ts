import type { OfferStatus } from '../types'
import type { TradingResponse } from './xml'

/**
 * Trading API error 17, "Artikel kann nicht aufgerufen werden": the listing was removed (e.g.
 * deleted by hand in Seller Hub) or belongs to another seller. GetItem answers it for a scheduled
 * listing deleted on ebay.de (production, 2026-12-03); a listing that ended normally or sold
 * answers Success with ListingStatus Completed instead.
 */
const ITEM_NOT_ACCESSIBLE = '17'

/** eBay says the offer's listing no longer exists (Id 9). Never true for an ended or sold one. */
export function listingGone(response: TradingResponse): boolean {
  return (
    response.ack === 'Failure' &&
    response.errors.some((e) => e.severity === 'Error' && e.code === ITEM_NOT_ACCESSIBLE)
  )
}

/**
 * The offer's status after GetItem (ListingStatus, QuantitySold, StartTime) for a scheduled or
 * live offer (Id 9). Any other failure keeps the status: the next start asks again.
 */
export function statusFromGetItem(
  current: OfferStatus,
  item: TradingResponse,
  now: Date
): OfferStatus {
  if (listingGone(item)) return 'deleted'
  if (item.ack === 'Failure') return current
  const listingStatus = item.get('ListingStatus')
  const sold = Number(item.get('QuantitySold') ?? '0') > 0
  const started = item.get('StartTime')
  if (listingStatus === 'Completed' || listingStatus === 'Ended') return sold ? 'sold' : 'ended'
  if (listingStatus === 'Active' && started && new Date(started) <= now) return 'live'
  return current
}
