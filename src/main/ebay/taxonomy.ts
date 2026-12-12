import { toCategoryAspects, type EbayAspectsResponse } from '@shared/ebay/aspects'
import type { CategoryAspect, ConditionOption, EbayCategory } from '@shared/types'
import { memoize } from '@shared/memo'
import { ebayGet } from './client'

/** Category tree id per marketplace, looked up once even when suggestions run side by side. */
const treeIdFor = memoize(async (marketplace: string): Promise<string> => {
  const data = await ebayGet<{ categoryTreeId: string }>(
    '/commerce/taxonomy/v1/get_default_category_tree_id',
    { marketplace_id: marketplace }
  )
  return data.categoryTreeId
})

const categoryTreeId = (): Promise<string> => treeIdFor('EBAY_DE')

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

/**
 * Condition values ebay.de allows in a category (Id 6), once per category for the session:
 * Zustand and Zusammenfassung both ask for them.
 */
export const conditionsForCategory = memoize(
  async (categoryId: string): Promise<ConditionOption[]> => {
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
)

/**
 * Item specifics ebay.de defines for a category, required ones marked (Id 5). They hardly
 * change, so once per category for the session is enough.
 */
export const aspectsForCategory = memoize(async (categoryId: string): Promise<CategoryAspect[]> =>
  toCategoryAspects(
    await ebayGet<EbayAspectsResponse>(
      `/commerce/taxonomy/v1/category_tree/${await categoryTreeId()}/get_item_aspects_for_category`,
      { category_id: categoryId }
    )
  )
)
