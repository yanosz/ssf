import { CategoryPicker } from '../components/CategoryPicker'
import type { Offer } from '@shared/types'

interface Props {
  offer: Offer
  onChange: (offer: Offer) => void
}

function linesToAspects(text: string): Offer['aspects'] {
  return text
    .split('\n')
    .map((line) => line.split(':'))
    .filter((parts) => parts.length >= 2 && parts[0].trim())
    .map(([name, ...rest]) => ({ name: name.trim(), value: rest.join(':').trim() }))
}

/** Kategorie & Merkmale (Ids 5, 28): the eBay category, item specifics, size and weight. */
export function DetailsStep({ offer, onChange }: Props): React.JSX.Element {
  return (
    <section className="item-step">
      <h2>Kategorie &amp; Merkmale</h2>
      <CategoryPicker offer={offer} onChange={onChange} />
      <label>
        Artikelmerkmale <span className="muted">(Name: Wert, eine Zeile pro Merkmal)</span>
        <textarea
          rows={4}
          defaultValue={offer.aspects.map((a) => `${a.name}: ${a.value}`).join('\n')}
          key={offer.drafts.length}
          onBlur={(e) => onChange({ ...offer, aspects: linesToAspects(e.target.value) })}
        />
      </label>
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
