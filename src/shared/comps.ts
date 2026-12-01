import type { Comp } from './types'

/** With fewer comparable listings than this the search is repeated with fewer words. */
export const ENOUGH_COMPS = 4
const MIN_WORDS = 2

/** The title as search words, without the characters that mean "or" in eBay's search. */
export function searchWords(title: string): string[] {
  return title.replace(/[(),]/g, ' ').split(/\s+/).filter(Boolean)
}

/** A shipping option of a listing as the Browse API returns it. */
export interface EbayShippingOption {
  shippingCost?: { value: string; currency: string }
}

/** The cheapest shipping cost eBay names for a listing; undefined when it names none. */
export function cheapestShippingEur(options: EbayShippingOption[] | undefined): number | undefined {
  const costs = (options ?? [])
    .filter((o) => o.shippingCost?.currency === 'EUR')
    .map((o) => Number(o.shippingCost!.value))
    .filter((cost) => Number.isFinite(cost))
  return costs.length > 0 ? Math.min(...costs) : undefined
}

/**
 * A comp as the price AI reads it (Id 7): item price, shipping and the total a buyer compares.
 * Sellers move part of the price into the shipping (3 EUR + 5.95 EUR), so the item price alone
 * misleads, most of all for cheap things.
 */
export function compLine(comp: Comp): string {
  const price =
    comp.shippingEur === undefined
      ? `${comp.priceEur.toFixed(2)} EUR, Versand unbekannt oder nur Abholung`
      : `${comp.priceEur.toFixed(2)} EUR + ${comp.shippingEur.toFixed(2)} EUR Versand = ${(comp.priceEur + comp.shippingEur).toFixed(2)} EUR`
  return `- ${price} | ${comp.condition ?? '?'} | ${comp.title}`
}

export interface CompSearch {
  /** The words that were searched for; shown in the Preis step. */
  query: string
  comps: Comp[]
}

/**
 * Comparable listings for a title (Id 7). eBay's search returns only listings that contain every
 * word, and my titles fill the 80 characters with keywords, so the whole title finds nothing but
 * itself. A title starts with its key terms, so this looks for the longest beginning that still
 * finds enough listings, by halving (four or five searches for a full title). If no beginning
 * finds enough, the one that found the most wins.
 */
export async function findComps(
  title: string,
  search: (query: string) => Promise<Comp[]>
): Promise<CompSearch> {
  const words = searchWords(title)
  let found: CompSearch = { query: '', comps: [] }
  let low = Math.min(MIN_WORDS, words.length)
  let high = words.length
  while (low > 0 && low <= high) {
    const count = Math.ceil((low + high) / 2)
    const query = words.slice(0, count).join(' ')
    const comps = await search(query)
    if (comps.length >= ENOUGH_COMPS) {
      found = { query, comps }
      low = count + 1
    } else {
      if (found.comps.length < ENOUGH_COMPS && comps.length > found.comps.length) {
        found = { query, comps }
      }
      high = count - 1
    }
  }
  return found
}
