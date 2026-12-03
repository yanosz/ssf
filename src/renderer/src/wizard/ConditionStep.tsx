import { useEffect, useState } from 'react'
import { defaultCondition } from '@shared/ebay/categories'
import { KA_CONDITIONS, KA_DEFAULT_CONDITION } from '@shared/kleinanzeigen'
import type { ConditionOption, Offer } from '@shared/types'
import { api } from '../api'

interface Props {
  offer: Offer
  onChange: (offer: Offer) => void
}

/**
 * Zustand (Id 6): eBay condition from the category's allowed values, plus my free text. An offer
 * made for Kleinanzeigen (Id 39) has the four conditions of their form instead.
 */
export function ConditionStep({ offer, onChange }: Props): React.JSX.Element {
  const forKleinanzeigen = offer.platform === 'kleinanzeigen'
  const [loaded, setLoaded] = useState<ConditionOption[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const categoryId = offer.ebayCategory?.id
  const options = forKleinanzeigen ? KA_CONDITIONS : loaded

  // Load the category's allowed values; preselect "Gebraucht" (or the first) if nothing valid is set.
  useEffect(() => {
    if (forKleinanzeigen) {
      if (!KA_CONDITIONS.some((o) => o.id === offer.conditionId)) {
        onChange({ ...offer, conditionId: KA_DEFAULT_CONDITION })
      }
      return
    }
    if (!categoryId) return
    let active = true
    api
      .getConditions(categoryId)
      .then((list) => {
        if (!active) return
        setLoaded(list)
        if (!list.some((o) => o.id === offer.conditionId)) {
          onChange({ ...offer, conditionId: defaultCondition(list) })
        }
      })
      .catch((e) => active && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryId, forKleinanzeigen])

  return (
    <section className="item-step">
      <h2>Zustand</h2>
      {!categoryId && !forKleinanzeigen ? (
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
        <span className="muted">
          (Mängel, fehlende Teile, Alter, Nutzung; steht so{' '}
          {forKleinanzeigen ? 'in der Anzeige' : 'im Angebot'})
        </span>
        <textarea
          spellCheck
          lang="de"
          rows={4}
          placeholder="z.B. Zwei Jahre genutzt, kleiner Fleck am linken Ärmel, Reißverschluss einwandfrei"
          value={offer.conditionText}
          onChange={(e) => onChange({ ...offer, conditionText: e.target.value })}
        />
      </label>
    </section>
  )
}
