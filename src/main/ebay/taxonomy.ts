import { toCategoryAspects, type EbayAspectsResponse } from '@shared/ebay/aspects'
import type { CategoryAspect, ConditionOption, EbayCategory } from '@shared/types'
import { ebayGet } from './client'

/** Category tree of ebay.de, looked up once. */
let treeId: string | undefined

async function categoryTreeId(): Promise<string> {
  if (treeId) return treeId
  const data = await ebayGet<{ categoryTreeId: string }>(
    '/commerce/taxonomy/v1/get_default_category_tree_id',
    { marketplace_id: 'EBAY_DE' }
  )
  treeId = data.categoryTreeId
  return treeId
}

interface SuggestionResponse {
  categorySuggestions?: {
    category: { categoryId: string; categoryName: string }
    categoryTreeNodeAncestors?: { categoryName: string }[]
  }[]
}

/** Leaf categories eBay suggests for a product description, best first. */
export async function suggestCategories(query: string): Promise<EbayCategory[]> {
  if (!query.trim()) return []
  const data = await ebayGet<SuggestionResponse>(
    `/commerce/taxonomy/v1/category_tree/${await categoryTreeId()}/get_category_suggestions`,
    { q: query.trim() }
  )
  return (data.categorySuggestions ?? []).map((s) => ({
    id: s.category.categoryId,
    path: [
      ...(s.categoryTreeNodeAncestors ?? []).map((a) => a.categoryName).reverse(),
      s.category.categoryName
    ].join(' > ')
  }))
}

interface ConditionResponse {
  itemConditionPolicies?: {
    categoryId: string
    itemConditions?: { conditionId: string; conditionDescription: string }[]
  }[]
}

/** Condition values ebay.de allows in a category (Id 6). */
export async function conditionsForCategory(categoryId: string): Promise<ConditionOption[]> {
  const data = await ebayGet<ConditionResponse>(
    '/sell/metadata/v1/marketplace/EBAY_DE/get_item_condition_policies',
    { filter: `categoryIds:{${categoryId}}` }
  )
  const policy = data.itemConditionPolicies?.find((p) => p.categoryId === categoryId)
  return (policy?.itemConditions ?? []).map((c) => ({
    id: c.conditionId,
    name: c.conditionDescription
  }))
}

/** Aspect lists per category id; they hardly change, so once per session is enough. */
const aspectCache = new Map<string, Promise<CategoryAspect[]>>()

/** Item specifics ebay.de defines for a category, required ones marked (Id 5). */
export function aspectsForCategory(categoryId: string): Promise<CategoryAspect[]> {
  let cached = aspectCache.get(categoryId)
  if (!cached) {
    cached = categoryTreeId()
      .then((tree) =>
        ebayGet<EbayAspectsResponse>(
          `/commerce/taxonomy/v1/category_tree/${tree}/get_item_aspects_for_category`,
          { category_id: categoryId }
        )
      )
      .then(toCategoryAspects)
    // a failed call is asked again next time instead of being remembered
    cached.catch(() => aspectCache.delete(categoryId))
    aspectCache.set(categoryId, cached)
  }
  return cached
}
