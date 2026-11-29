import { useEffect, useState } from 'react'
import { requiredAspectsOf } from '@shared/ebay/aspects'
import type { CategoryAspect, Offer } from '@shared/types'
import { api } from '../api'

/**
 * eBay's item specifics for the offer's category (Id 5), null until loaded or when eBay cannot
 * be reached. An offer that does not know yet which of them are required (made before this
 * check, or another category) is told, so the missing ones show up before the listing.
 */
export function useCategoryAspects(
  offer: Offer,
  onChange: (offer: Offer) => void
): CategoryAspect[] | null {
  const categoryId = offer.ebayCategory?.id ?? null
  const [loaded, setLoaded] = useState<{ categoryId: string; aspects: CategoryAspect[] } | null>(
    null
  )

  useEffect(() => {
    if (!categoryId) return
    let active = true
    api
      .getCategoryAspects(categoryId)
      .then((aspects) => active && setLoaded({ categoryId, aspects }))
      .catch((error) => console.error('category aspects failed', error))
    return () => {
      active = false
    }
  }, [categoryId])

  const current = loaded !== null && loaded.categoryId === categoryId ? loaded : null
  useEffect(() => {
    if (current && offer.requiredAspects?.categoryId !== current.categoryId) {
      onChange({
        ...offer,
        requiredAspects: requiredAspectsOf(current.categoryId, current.aspects)
      })
    }
  }, [current, offer, onChange])

  return current?.aspects ?? null
}
