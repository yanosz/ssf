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
 * finds enough listings. Every beginning from two words up to the whole title is searched at
 * once (Id 37: about 0.8 s instead of 3-4 s one search after the other; a dozen searches at most
 * for one proposal). If no beginning finds enough, the one that found the most wins, on a tie
 * the longer one.
 */
export async function findComps(
  title: string,
  search: (query: string) => Promise<Comp[]>
): Promise<CompSearch> {
  const words = searchWords(title)
  const counts: number[] = []
  for (let count = Math.min(MIN_WORDS, words.length); count <= words.length; count++) {
    if (count > 0) counts.push(count)
  }
  const results = await Promise.all(
    counts.map(async (count): Promise<CompSearch> => {
      const query = words.slice(0, count).join(' ')
      return { query, comps: await search(query) }
    })
  )
  const enough = results.filter((r) => r.comps.length >= ENOUGH_COMPS)
  if (enough.length > 0) return enough[enough.length - 1]
  return results.reduce<CompSearch>((best, r) => (r.comps.length >= best.comps.length ? r : best), {
    query: '',
    comps: []
  })
}
