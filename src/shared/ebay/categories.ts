import type { EbayCategory, ConditionOption, Offer } from '../types'

/** Merges suggestion lists in order, dropping repeated category ids. */
export function mergeCategories(...lists: EbayCategory[][]): EbayCategory[] {
  const seen = new Set<string>()
  const merged: EbayCategory[] = []
  for (const list of lists) {
    for (const category of list) {
      if (seen.has(category.id)) continue
      seen.add(category.id)
      merged.push(category)
    }
  }
  return merged
}

/** "Gebraucht" (3000) where the category allows it, otherwise the first option (Id 6). */
export function defaultCondition(options: ConditionOption[]): string | null {
  if (options.length === 0) return null
  return options.find((o) => o.id === '3000')?.id ?? options[0].id
}

/** Last segment of a category path, e.g. "Sport > Wintersport > Bekleidung" -> "Bekleidung". */
export function leafName(path: string): string {
  const parts = path
    .split('>')
    .map((p) => p.trim())
    .filter(Boolean)
  return parts[parts.length - 1] ?? ''
}

/**
 * What eBay's category suggestions are asked for (Id 5): the given text (the title or my own
 * search), the AI's search terms and the last segment of the AI's category path, each once.
 */
export function categoryQueries(
  text: string,
  offer: Pick<Offer, 'drafts' | 'categoryPath'>
): string[] {
  const terms = offer.drafts.at(-1)?.draft.categorySearchTerms ?? []
  return [...new Set([text, ...terms, leafName(offer.categoryPath)].filter(Boolean))]
}
