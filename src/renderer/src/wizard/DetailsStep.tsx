import { useState } from 'react'
import { aspectKey, requiredAspectNames } from '@shared/ebay/aspects'
import type { AppConfig, Offer } from '@shared/types'
import { api } from '../api'
import { CategoryPicker } from '../components/CategoryPicker'
import { ModelChoice } from '../components/ModelChoice'
import { useCategoryAspects } from '../hooks/useCategoryAspects'

interface Props {
  offer: Offer
  config: AppConfig
  onConfig: (config: AppConfig) => void
  onChange: (offer: Offer) => void
}

type Aspect = Offer['aspects'][number]

/** Kategorie & Merkmale (Ids 5, 28): the eBay category, item specifics, size and weight. */
export function DetailsStep({ offer, config, onConfig, onChange }: Props): React.JSX.Element {
  const ebayAspects = useCategoryAspects(offer, onChange)
  const [filling, setFilling] = useState(false)
  const [fillError, setFillError] = useState<string | null>(null)

  // eBay's own specifics of the category, filled in by the AI. `picked` is a category I just
  // chose: it is saved first, since the main process works on the stored offer.
  const fill = async (picked?: Offer): Promise<void> => {
    setFilling(true)
    setFillError(null)
    try {
      if (picked) await api.saveOffer(picked)
      onChange(await api.fillAspects(offer.id))
    } catch (e) {
      setFillError(e instanceof Error ? e.message : String(e))
    } finally {
      setFilling(false)
    }
  }
  const pickCategory = (next: Offer): void => {
    onChange(next)
    // every category has its own specifics; those of the new one are filled right away
    void fill(next)
  }

  const required = requiredAspectNames(offer)
  const requiredKeys = new Set(required.map(aspectKey))
  const present = new Set(offer.aspects.map((a) => aspectKey(a.name)))
  // required specifics I do not have yet come first, with an empty value to fill in
  const rows: Aspect[] = [
    ...required
      .filter((name) => !present.has(aspectKey(name)))
      .map((name) => ({ name, value: '' })),
    ...offer.aspects
  ]
  const setRows = (next: Aspect[]): void => onChange({ ...offer, aspects: next })
  const editRow = (index: number, patch: Partial<Aspect>): void =>
    setRows(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  // eBay's values as suggestions for the specifics eBay knows
  const listIds = new Map(
    (ebayAspects ?? []).map((a, i) => [aspectKey(a.name), `aspect-values-${i}`])
  )
  const usedLists = new Set(rows.map((row) => aspectKey(row.name)).filter((k) => listIds.has(k)))

  return (
    <section className="item-step">
      <h2>Kategorie &amp; Merkmale</h2>
      <CategoryPicker offer={offer} onChange={pickCategory} />
      <div className="aspects">
        <span>
          Artikelmerkmale{' '}
          <span className="muted">(eBays Werte erscheinen als Vorschläge beim Tippen)</span>
        </span>
        <div className="aspect-rows">
          {rows.map((row, i) => {
            const key = aspectKey(row.name)
            const isRequired = requiredKeys.has(key)
            return (
              <div key={i} className="aspect-row">
                <input
                  value={row.name}
                  placeholder="Name"
                  list="aspect-names"
                  onChange={(e) => editRow(i, { name: e.target.value })}
                />
                <input
                  className={isRequired && !row.value.trim() ? 'missing' : undefined}
                  value={row.value}
                  placeholder={isRequired ? 'eBay verlangt einen Wert' : 'Wert'}
                  list={listIds.get(key)}
                  onChange={(e) => editRow(i, { value: e.target.value })}
                />
                {isRequired ? (
                  <span className="required-mark" title="eBay verlangt dieses Merkmal">
                    Pflicht
                  </span>
                ) : (
                  <button
                    className="link"
                    title="Merkmal entfernen"
                    onClick={() => setRows(rows.filter((_, k) => k !== i))}
                  >
                    ×
                  </button>
                )}
              </div>
            )
          })}
        </div>
        <datalist id="aspect-names">
          {(ebayAspects ?? []).map((a) => (
            <option key={a.name} value={a.name} />
          ))}
        </datalist>
        {(ebayAspects ?? [])
          .filter((a) => usedLists.has(aspectKey(a.name)))
          .map((a) => (
            <datalist key={a.name} id={listIds.get(aspectKey(a.name))}>
              {a.values.map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
          ))}
        <div className="row">
          <button disabled={filling || !offer.ebayCategory} onClick={() => void fill()}>
            Merkmale von der KI ausfüllen lassen
          </button>
          <button className="link" onClick={() => setRows([...rows, { name: '', value: '' }])}>
            + Merkmal
          </button>
        </div>
        <ModelChoice
          task="details"
          what="Kategorie und Merkmale"
          config={config}
          onConfig={onConfig}
        />
      </div>
      {filling && (
        <p className="notice busy">
          <span className="spinner" aria-hidden="true" />
          Die KI füllt die Merkmale aus, die eBay für diese Kategorie kennt …
        </p>
      )}
      {!filling && fillError && (
        <p className="notice error">Merkmale ausfüllen hat nicht geklappt: {fillError}</p>
      )}
      <p className="muted">
        Geschätzt:{' '}
        {offer.dimensionsCm
          ? `${offer.dimensionsCm.length} × ${offer.dimensionsCm.width} × ${offer.dimensionsCm.height} cm`
          : 'Maße unbekannt'}
        , {offer.weightKg != null ? `${offer.weightKg} kg` : 'Gewicht unbekannt'}
      </p>
    </section>
  )
}
