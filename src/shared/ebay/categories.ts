import type { EbayCategory, ConditionOption } from '../types'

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
