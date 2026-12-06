import type { Offer, Platform } from './types'

/** The views of the offer list (Id 39): one per place to sell. */
export const VIEWS = [
  { key: 'ebay', label: 'ebay.de' },
  { key: 'kleinanzeigen', label: 'Kleinanzeigen' },
  { key: 'finn', label: 'finn.no' }
] as const

export type ViewKey = (typeof VIEWS)[number]['key']

export function isPlatform(value: unknown): value is Platform {
  return value === 'ebay' || value === 'kleinanzeigen' || value === 'finn'
}

/** The platform "Neues Angebot" creates an offer for in a view; null = not possible there yet. */
export function platformOfView(view: ViewKey): Platform | null {
  // finn.no stays off until its wizard speaks Norwegian (Id 40): no German wizard for a finn offer
  if (view === 'finn') return null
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

/** Where an offer stands on FINN (Id 40), in Norwegian like the whole finn.no view. */
function finnStatus(finn: Offer['finn']): string {
  if (!finn) return 'Utkast'
  return finn.publishedAt ? 'Lagt ut' : 'Utkast på FINN'
}

/**
 * Where an offer stands in the place its view is about: in plain German, in Norwegian in the
 * finn.no view.
 */
export function statusInView(
  offer: Pick<Offer, 'status' | 'kleinanzeigen' | 'finn'>,
  view: ViewKey
): string {
  if (view === 'kleinanzeigen') return offer.kleinanzeigen ? 'Eingestellt' : 'Entwurf'
  if (view === 'finn') return finnStatus(offer.finn)
  return EBAY_STATUS[offer.status]
}
