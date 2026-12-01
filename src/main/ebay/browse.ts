import { cheapestShippingEur, type EbayShippingOption } from '@shared/comps'
import type { Comp } from '@shared/types'
import { ebayGet } from './client'

interface SearchResponse {
  itemSummaries?: {
    title: string
    price?: { value: string; currency: string }
    itemWebUrl: string
    legacyItemId?: string
    condition?: string
    shippingOptions?: EbayShippingOption[]
  }[]
}

/**
 * Active listings on ebay.de that contain every word of the query, cheapest first by eBay's
 * order, which is item price plus shipping (Id 7). Sold
 * prices would need the limited-release Marketplace Insights API, so comps are active listings
 * only: fixed price or auction with Sofort-Kaufen, which is what the search returns by itself.
 * My own listing of the thing (`ownItemId`) is no comparison and left out.
 */
export async function searchComps(
  query: string,
  ownItemId: string | null = null,
  limit = 8
): Promise<Comp[]> {
  if (!query.trim()) return []
  const data = await ebayGet<SearchResponse>('/buy/browse/v1/item_summary/search', {
    q: query.trim(),
    sort: 'price',
    limit: String(limit)
  })
  return (data.itemSummaries ?? [])
    .filter((i) => i.price?.currency === 'EUR' && (!ownItemId || i.legacyItemId !== ownItemId))
    .map((i) => ({
      title: i.title,
      priceEur: Number(i.price!.value),
      shippingEur: cheapestShippingEur(i.shippingOptions),
      url: i.itemWebUrl,
      condition: i.condition ?? null
    }))
}
