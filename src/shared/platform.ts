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

/** The platform "Neues Angebot" creates an offer for in a view: the view's own. */
export function platformOfView(view: ViewKey): Platform {
  return view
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

const KLEINANZEIGEN_STATUS = ['Entwurf', 'Eingestellt']
const FINN_STATUS = ['Utkast', 'Utkast på FINN', 'Lagt ut']

/** Where an offer stands on FINN (Id 40), in Norwegian like the whole finn.no view. */
function finnStatus(finn: Offer['finn']): string {
  if (!finn) return FINN_STATUS[0]
  return finn.publishedAt ? FINN_STATUS[2] : FINN_STATUS[1]
}

/**
 * Where an offer stands in the place its view is about: in plain German, in Norwegian in the
 * finn.no view.
 */
export function statusInView(
  offer: Pick<Offer, 'status' | 'kleinanzeigen' | 'finn'>,
  view: ViewKey
): string {
  if (view === 'kleinanzeigen') return KLEINANZEIGEN_STATUS[offer.kleinanzeigen ? 1 : 0]
  if (view === 'finn') return finnStatus(offer.finn)
  return EBAY_STATUS[offer.status]
}

/** The states of a view in the order an offer goes through them; the status column sorts so. */
function statusesOfView(view: ViewKey): string[] {
  if (view === 'kleinanzeigen') return KLEINANZEIGEN_STATUS
  if (view === 'finn') return FINN_STATUS
  return Object.values(EBAY_STATUS)
}

type ListedOffer = Pick<Offer, 'title' | 'status' | 'updatedAt' | 'kleinanzeigen' | 'finn'>

export type SortColumn = 'title' | 'status' | 'changed'
export interface ListSort {
  column: SortColumn
  descending: boolean
}

/** What the list shows first: the last change, newest first. */
export const DEFAULT_SORT: ListSort = { column: 'changed', descending: true }

/** A click on a column's header: sort by it, a second click turns the order round. */
export function nextSort(sort: ListSort, column: SortColumn): ListSort {
  if (sort.column === column) return { column, descending: !sort.descending }
  // a new column starts the way one reads it: A to Z, first state first, newest change first
  return { column, descending: column === 'changed' }
}

/**
 * Sorts a view's offers by a column. Titles compare in the view's language (case ignored,
 * "2" before "10"), offers without a title come last either way. Ties: newest change first.
 */
export function sortOffers<T extends ListedOffer>(
  offers: T[],
  view: ViewKey,
  sort: ListSort,
  locale: string
): T[] {
  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true })
  const states = statusesOfView(view)
  const newestFirst = (a: T, b: T): number => b.updatedAt.localeCompare(a.updatedAt)
  const sign = sort.descending ? -1 : 1
  const compare = (a: T, b: T): number => {
    if (sort.column === 'changed') return sign * -newestFirst(a, b)
    if (sort.column === 'status') {
      const order = states.indexOf(statusInView(a, view)) - states.indexOf(statusInView(b, view))
      return sign * order || newestFirst(a, b)
    }
    const titleA = a.title.trim()
    const titleB = b.title.trim()
    if (!titleA || !titleB) return (titleA ? -1 : 0) + (titleB ? 1 : 0) || newestFirst(a, b)
    return sign * collator.compare(titleA, titleB) || newestFirst(a, b)
  }
  return [...offers].sort(compare)
}

export interface StatusOption {
  status: string
  count: number
}

/** The states that occur among a view's offers, with how many, in the order of the states. */
export function statusOptions(offers: ListedOffer[], view: ViewKey): StatusOption[] {
  const counts = new Map<string, number>()
  for (const offer of offers) {
    const status = statusInView(offer, view)
    counts.set(status, (counts.get(status) ?? 0) + 1)
  }
  return statusesOfView(view)
    .filter((status) => counts.has(status))
    .map((status) => ({ status, count: counts.get(status)! }))
}

/**
 * What a view of the list shows (Id 39): its offers with the chosen status, sorted. A chosen
 * status that no offer has any more (the last one sold, was deleted) shows all again, and
 * `status` says which one is in effect, null for all.
 */
export function offersInView<T extends ListedOffer & Pick<Offer, 'platform'>>(
  offers: T[],
  view: ViewKey,
  chosen: string | null,
  sort: ListSort,
  locale: string
): { offers: T[]; total: number; statuses: StatusOption[]; status: string | null } {
  const all = offers.filter((offer) => inView(offer, view))
  const statuses = statusOptions(all, view)
  const status = statuses.some((option) => option.status === chosen) ? chosen : null
  const shown = status === null ? all : all.filter((offer) => statusInView(offer, view) === status)
  return { offers: sortOffers(shown, view, sort, locale), total: all.length, statuses, status }
}
