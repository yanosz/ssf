import type { Offer, Platform } from './types'

/**
 * The views of the offer list (Id 39): one per place to sell. finn.no is shown as planned
 * (Id 40): it has a view, but no offer can be made for it yet.
 */
export const VIEWS = [
  { key: 'ebay', label: 'ebay.de' },
  { key: 'kleinanzeigen', label: 'Kleinanzeigen' },
  { key: 'finn', label: 'finn.no' }
] as const

export type ViewKey = (typeof VIEWS)[number]['key']

export function isPlatform(value: unknown): value is Platform {
  return value === 'ebay' || value === 'kleinanzeigen'
}

/** The platform "Neues Angebot" creates an offer for in a view; null = not possible there yet. */
export function platformOfView(view: ViewKey): Platform | null {
  return isPlatform(view) ? view : null
}

export function platformLabel(platform: Platform): string {
  return VIEWS.find((v) => v.key === platform)!.label
}

/**
 * Whether an offer shows in a view: the offers made for that platform. An eBay offer that also
 * has an ad on Kleinanzeigen (Id 32) shows in both views, each with its state there.
 */
export function inView(offer: Pick<Offer, 'platform' | 'kleinanzeigen'>, view: ViewKey): boolean {
  if (offer.platform === view) return true
  return view === 'kleinanzeigen' && !!offer.kleinanzeigen
}

const EBAY_STATUS: Record<Offer['status'], string> = {
  draft: 'Entwurf',
  scheduled: 'Geplant',
  live: 'Online',
  sold: 'Verkauft',
  ended: 'Beendet',
  discarded: 'Verworfen',
  deleted: 'Bei eBay gelöscht'
}

/** Where an offer stands in the place its view is about, in plain German. */
export function statusInView(
  offer: Pick<Offer, 'status' | 'kleinanzeigen'>,
  view: ViewKey
): string {
  if (view === 'kleinanzeigen') return offer.kleinanzeigen ? 'Eingestellt' : 'Entwurf'
  return EBAY_STATUS[offer.status]
}
