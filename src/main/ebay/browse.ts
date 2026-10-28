import type { Comp } from '@shared/types'
import { ebayGet } from './client'

interface SearchResponse {
  itemSummaries?: {
    title: string
    price?: { value: string; currency: string }
    itemWebUrl: string
    condition?: string
  }[]
}

/**
 * Comparable active listings on ebay.de, cheapest first (Id 7). Sold prices would need the
 * limited-release Marketplace Insights API, so comps are active listings only.
 */
export async function searchComps(query: string, limit = 8): Promise<Comp[]> {
  if (!query.trim()) return []
  const data = await ebayGet<SearchResponse>('/buy/browse/v1/item_summary/search', {
    q: query.trim(),
    sort: 'price',
    limit: String(limit)
  })
  return (data.itemSummaries ?? [])
    .filter((i) => i.price?.currency === 'EUR')
    .map((i) => ({
      title: i.title,
      priceEur: Number(i.price!.value),
      url: i.itemWebUrl,
      condition: i.condition ?? null
    }))
}
