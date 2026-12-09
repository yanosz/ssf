import { statusInView } from './platform'
import type { Offer } from './types'

/**
 * The start refresh (Id 9): what eBay said about the offers' listings, for the offer list to
 * show, so the list never changes without saying why.
 */

/** One offer whose status on ebay.de changed, with the labels the ebay.de view shows. */
export interface StatusChange {
  id: string
  title: string
  from: string
  to: string
  /** The offer now follows a listing relisted on ebay.de (new item id). */
  relisted: boolean
}

export interface StatusRefresh {
  /** All offers after the refresh. */
  offers: Offer[]
  /** How many offers eBay was asked about; 0: none has a listing to ask about. */
  asked: number
  changes: StatusChange[]
  /** What went wrong, in plain German; null when every answer came. */
  problem: string | null
}

type Compared = Pick<Offer, 'id' | 'title' | 'status' | 'kleinanzeigen' | 'finn' | 'ebay'>

/**
 * The offers whose ebay.de status or listing changed between two snapshots, in the order of
 * `before`. Offers that came or went between them are not changes of eBay's.
 */
export function statusChanges(before: Compared[], after: Compared[]): StatusChange[] {
  const now = new Map(after.map((offer) => [offer.id, offer]))
  const changes: StatusChange[] = []
  for (const old of before) {
    const offer = now.get(old.id)
    if (!offer) continue
    const from = statusInView(old, 'ebay')
    const to = statusInView(offer, 'ebay')
    const relisted =
      !!old.ebay.itemId && !!offer.ebay.itemId && old.ebay.itemId !== offer.ebay.itemId
    if (from === to && !relisted) continue
    changes.push({ id: offer.id, title: offer.title.trim(), from, to, relisted })
  }
  return changes
}

/** What changed, e.g. "Beendet → Online (neu eingestellt)". */
export function changeText(change: StatusChange): string {
  return `${change.from} → ${change.to}${change.relisted ? ' (neu eingestellt)' : ''}`
}

/** One change as the list says it, e.g. "I Robot DVD: Beendet → Online (neu eingestellt)". */
export function changeLine(change: StatusChange, untitled: string): string {
  return `${change.title || untitled}: ${changeText(change)}`
}

/**
 * What went wrong for some offers, in one plain German sentence: how many eBay could not be
 * asked about and the first reason.
 */
export function failureText(failed: number, asked: number, reason: string): string {
  if (failed === asked) return `eBay konnte nicht gefragt werden: ${reason}`
  const verb = failed === 1 ? 'konnte' : 'konnten'
  return `${failed} von ${asked} Angeboten ${verb} bei eBay nicht abgefragt werden: ${reason}`
}
