import { useEffect, useState } from 'react'
import { defaultCondition } from '@shared/ebay/categories'
import { FINN_CONDITIONS, FINN_DEFAULT_CONDITION } from '@shared/finn'
import { KA_CONDITIONS, KA_DEFAULT_CONDITION } from '@shared/kleinanzeigen'
import type { ConditionOption, Offer } from '@shared/types'
import { api } from '../api'
import { textsFor } from '../texts'

interface Props {
  offer: Offer
  onChange: (offer: Offer) => void
}

/** The fixed conditions of a place's own form: Kleinanzeigen (Id 39), finn.no (Id 40). */
const FORM_CONDITIONS: Partial<
  Record<Offer['platform'], { options: ConditionOption[]; preselected: string }>
> = {
  kleinanzeigen: { options: KA_CONDITIONS, preselected: KA_DEFAULT_CONDITION },
  finn: { options: FINN_CONDITIONS, preselected: FINN_DEFAULT_CONDITION }
}

/**
 * Zustand (Id 6): eBay condition from the category's allowed values, plus my free text. An offer
 * made for Kleinanzeigen (Id 39) or finn.no (Id 40) has the conditions of their form instead.
 */
export function ConditionStep({ offer, onChange }: Props): React.JSX.Element {
  const form = FORM_CONDITIONS[offer.platform]
  const forKleinanzeigen = offer.platform === 'kleinanzeigen'
  // German, Norwegian for finn.no (Id 40)
  const texts = textsFor(offer.platform)
  const t = texts.condition
  const [loaded, setLoaded] = useState<ConditionOption[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const categoryId = offer.ebayCategory?.id
  const options = form ? form.options : loaded

  // Load the category's allowed values; preselect "Gebraucht" (or the first) if nothing valid is set.
  useEffect(() => {
    if (form) {
      if (!form.options.some((o) => o.id === offer.conditionId)) {
        onChange({ ...offer, conditionId: form.preselected })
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
  }, [categoryId, form])

  return (
    <section className="item-step">
      <h2>{t.heading}</h2>
      {!categoryId && !form ? (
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
        {t.text} <span className="muted">{t.textHint(forKleinanzeigen)}</span>
        <textarea
          spellCheck
          lang={texts.lang}
          rows={4}
          placeholder={t.placeholder}
          value={offer.conditionText}
          onChange={(e) => onChange({ ...offer, conditionText: e.target.value })}
        />
      </label>
    </section>
  )
}
