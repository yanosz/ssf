import { useEffect, useState } from 'react'
import { leafName, mergeCategories } from '@shared/ebay/categories'
import type { EbayCategory, Offer } from '@shared/types'
import { api } from '../api'

interface Props {
  offer: Offer
  onChange: (offer: Offer) => void
}

/** eBay category of the offer: proposed from the title, changeable via a search (Id 5). */
export function CategoryPicker({ offer, onChange }: Props): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState<EbayCategory[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const search = async (text: string): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      const lists = await Promise.all(
        [
          ...new Set(
            [
              text,
              ...(offer.drafts.at(-1)?.draft.categorySearchTerms ?? []),
              leafName(offer.categoryPath)
            ].filter(Boolean)
          )
        ].map((q) => api.searchCategories(q).catch(() => []))
      )
      setOptions(mergeCategories(offer.ebayCategory ? [offer.ebayCategory] : [], ...lists))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  // Load suggestions for the current title once per title.
  useEffect(() => {
    // Deferred so the state updates happen outside the effect itself.
    if (offer.title) void Promise.resolve().then(() => search(offer.title))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer.title, offer.categoryPath])

  const pick = (id: string): void => {
    const category = options.find((o) => o.id === id) ?? null
    onChange({ ...offer, ebayCategory: category, ebayCategoryPickedByMe: true, conditionId: null })
  }

  return (
    <div className="category-picker">
      <span>
        eBay-Kategorie{' '}
        <span className="muted">(Vorschlag der KI: {offer.categoryPath || '–'})</span>
      </span>
      <select value={offer.ebayCategory?.id ?? ''} onChange={(e) => pick(e.target.value)}>
        {!offer.ebayCategory && <option value="">– bitte wählen –</option>}
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.path}
          </option>
        ))}
      </select>
      <div className="row">
        <input
          placeholder="Andere Kategorie suchen, z.B. Eisschnelllauf Anzug"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && query.trim() && search(query.trim())}
        />
        <button disabled={busy || !query.trim()} onClick={() => search(query.trim())}>
          Suchen
        </button>
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  )
}
