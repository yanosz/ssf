import { useEffect, useState } from 'react'
import { defaultCondition } from '@shared/ebay/categories'
import type { ConditionOption, Offer } from '@shared/types'
import { api } from '../api'
import { SpellField } from '../components/SpellField'

interface Props {
  offer: Offer
  onChange: (offer: Offer) => void
}

/** Zustand (Id 6): eBay condition from the category's allowed values, plus my free text. */
export function ConditionStep({ offer, onChange }: Props): React.JSX.Element {
  const [options, setOptions] = useState<ConditionOption[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const categoryId = offer.ebayCategory?.id

  // Load the category's allowed values; preselect "Gebraucht" (or the first) if nothing valid is set.
  useEffect(() => {
    if (!categoryId) return
    let active = true
    api
      .getConditions(categoryId)
      .then((list) => {
        if (!active) return
        setOptions(list)
        if (!list.some((o) => o.id === offer.conditionId)) {
          onChange({ ...offer, conditionId: defaultCondition(list) })
        }
      })
      .catch((e) => active && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryId])

  return (
    <section className="item-step">
      <h2>Zustand</h2>
      {!categoryId ? (
        <p className="error">Erst im Schritt Kategorie & Merkmale eine eBay-Kategorie wählen.</p>
      ) : error ? (
        <p className="error">{error}</p>
      ) : !options ? (
        <p className="muted">Lade die erlaubten Zustände für die Kategorie …</p>
      ) : (
        <div className="conditions">
          {options.map((o) => (
            <label key={o.id} className="row">
              <input
                type="radio"
                name="condition"
                checked={offer.conditionId === o.id}
                onChange={() => onChange({ ...offer, conditionId: o.id })}
              />
              {o.name}
            </label>
          ))}
        </div>
      )}
      <label>
        Beschreibung des Zustands{' '}
        <span className="muted">(Mängel, fehlende Teile, Alter, Nutzung; steht so im Angebot)</span>
        <SpellField
          rows={4}
          placeholder="z.B. Zwei Jahre genutzt, kleiner Fleck am linken Ärmel, Reißverschluss einwandfrei"
          value={offer.conditionText}
          onChange={(t) => onChange({ ...offer, conditionText: t })}
        />
      </label>
    </section>
  )
}
