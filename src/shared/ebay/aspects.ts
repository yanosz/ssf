import type { CategoryAspect, Offer } from '../types'

/** The part of eBay's get_item_aspects_for_category answer the app uses. */
export interface EbayAspectsResponse {
  aspects?: {
    localizedAspectName: string
    aspectConstraint?: {
      aspectRequired?: boolean
      aspectUsage?: string
      aspectMode?: string
      itemToAspectCardinality?: string
    }
    aspectValues?: { localizedValue: string }[]
  }[]
}

/** eBay's item specifics of a category in the app's small shape, in eBay's order (Id 5). */
export function toCategoryAspects(data: EbayAspectsResponse): CategoryAspect[] {
  return (data.aspects ?? []).map((a) => ({
    name: a.localizedAspectName,
    required: a.aspectConstraint?.aspectRequired === true,
    recommended: a.aspectConstraint?.aspectUsage === 'RECOMMENDED',
    selectionOnly: a.aspectConstraint?.aspectMode === 'SELECTION_ONLY',
    multi: a.aspectConstraint?.itemToAspectCardinality === 'MULTI',
    values: (a.aspectValues ?? []).map((v) => v.localizedValue)
  }))
}

/** Specific names are compared like eBay does: case and surrounding spaces do not matter. */
export function aspectKey(name: string): string {
  return name.trim().toLowerCase()
}

/** What the offer remembers about a category: the names of its required specifics. */
export function requiredAspectsOf(
  categoryId: string,
  aspects: CategoryAspect[]
): { categoryId: string; names: string[] } {
  return { categoryId, names: aspects.filter((a) => a.required).map((a) => a.name) }
}

/** Required specifics of the offer's current category; none when the list is missing or stale. */
export function requiredAspectNames(offer: Offer): string[] {
  const known = offer.requiredAspects
  if (!known || !offer.ebayCategory || known.categoryId !== offer.ebayCategory.id) return []
  return known.names
}

/** Required specifics that are missing or have no value; eBay refuses the listing without them. */
export function missingRequiredAspects(offer: Offer): string[] {
  const required = requiredAspectNames(offer)
  if (required.length === 0) return []
  const filled = new Set(offer.aspects.filter((a) => a.value.trim()).map((a) => aspectKey(a.name)))
  return required.filter((name) => !filled.has(aspectKey(name)))
}
