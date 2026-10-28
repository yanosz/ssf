import { useEffect, useRef, useState } from 'react'
import { AI_COST_CAP_USD, formatUsd } from '@shared/ai/cost'
import { estimateShipping, tierById } from '@shared/shipping/dhl'
import { DHL_TIERS } from '@shared/shipping/dhlPrices'
import { DURATIONS, type DurationDays, type Offer } from '@shared/types'
import { api } from '../api'

interface Props {
  offer: Offer
  lastDurationDays: DurationDays
  onChange: (offer: Offer) => void
}

function eur(value: number): string {
  return `${value.toFixed(2).replace('.', ',')} €`
}

/** Preis & Versand (Ids 7, 8): comps, AI start price, duration, DHL tier and shipping yes/no. */
export function PriceStep({ offer, lastDurationDays, onChange }: Props): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)

  const propose = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      onChange(await api.proposePrice(offer.id))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  // First visit: fetch comps and the proposal right away; preselect the last used duration.
  useEffect(() => {
    if (started.current) return
    started.current = true
    if (!offer.priceProposal) void Promise.resolve().then(propose)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const estimate = estimateShipping(offer.dimensionsCm, offer.weightKg)
  const tier = tierById(offer.shippingTierId) ?? estimate?.tier ?? null
  const proposal = offer.priceProposal

  const setDuration = (days: DurationDays): void => {
    onChange({ ...offer, durationDays: days })
    void api.rememberDuration(days)
  }

  return (
    <section className="item-step">
      <h2>Preis &amp; Versand</h2>
      {busy && (
        <p className="notice busy">
          Suche Vergleichsangebote und lasse die KI einen Preis vorschlagen …
        </p>
      )}
      {error && (
        <p className="notice error">
          {error}{' '}
          <button className="link" disabled={busy} onClick={propose}>
            Nochmal
          </button>
        </p>
      )}

      <h3>Vergleichsangebote auf ebay.de</h3>
      {offer.comps.length === 0 ? (
        <p className="muted">
          {proposal ? 'Keine aktiven Vergleichsangebote gefunden.' : 'Noch nicht gesucht.'}
        </p>
      ) : (
        <ul className="comps">
          {offer.comps.map((c) => (
            <li key={c.url} className="row">
              <span className="price">{eur(c.priceEur)}</span>
              <a href={c.url} target="_blank" rel="noreferrer">
                {c.title}
              </a>
              {c.condition && <span className="muted">{c.condition}</span>}
            </li>
          ))}
        </ul>
      )}

      <h3>Startpreis</h3>
      {proposal && (
        <p className="muted">
          KI-Vorschlag: Startpreis {eur(proposal.startPriceEur)}, geschätzter Marktwert{' '}
          {eur(proposal.marketValueEur)}. {proposal.reasoning}
        </p>
      )}
      <label>
        Startpreis der Auktion in €
        <input
          type="number"
          min={1}
          step={1}
          value={offer.startPriceEur ?? ''}
          onChange={(e) =>
            onChange({
              ...offer,
              startPriceEur: e.target.value === '' ? null : Number(e.target.value)
            })
          }
        />
      </label>
      <button className="link" disabled={busy} onClick={propose}>
        Preis neu vorschlagen lassen
      </button>

      <h3>Laufzeit</h3>
      <div className="row durations">
        {DURATIONS.map((d) => (
          <label key={d} className="row">
            <input
              type="radio"
              name="duration"
              checked={offer.durationDays === d}
              onChange={() => setDuration(d)}
            />
            {d} {d === 1 ? 'Tag' : 'Tage'}
          </label>
        ))}
        {offer.durationDays === lastDurationDays && (
          <span className="muted">(wie beim letzten Angebot)</span>
        )}
      </div>

      <h3>Versand</h3>
      <p>Abholung wird immer angeboten.</p>
      <p className="muted">
        {estimate
          ? `Karton ca. ${estimate.box.lengthCm} × ${estimate.box.widthCm} × ${estimate.box.heightCm} cm, ${offer.weightKg} kg (Artikelmaße plus 10 cm je Seite).`
          : 'Maße oder Gewicht unbekannt, DHL-Stufe bitte von Hand wählen.'}
      </p>
      <label>
        DHL-Stufe
        <select
          value={offer.shippingTierId ?? ''}
          onChange={(e) => onChange({ ...offer, shippingTierId: e.target.value || null })}
        >
          <option value="">
            {estimate?.tier
              ? `automatisch: ${estimate.tier.name} (${eur(estimate.tier.priceEur)})`
              : 'automatisch: passt in keine DHL-Stufe'}
          </option>
          {DHL_TIERS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} ({eur(t.priceEur)}, bis {t.maxKg} kg, max. {t.maxCm.join(' × ')} cm)
            </option>
          ))}
        </select>
      </label>
      <label className="row">
        <input
          type="checkbox"
          disabled={!tier}
          checked={Boolean(tier) && offer.shippingEnabled}
          onChange={(e) => onChange({ ...offer, shippingEnabled: e.target.checked })}
        />
        Versand anbieten
        {tier ? `, Käufer zahlt ${eur(tier.priceEur)} (${tier.name})` : ' (keine DHL-Stufe passt)'}
      </label>
      {proposal && (
        <p className="muted">
          KI-Einschätzung: Versand{' '}
          {proposal.shippingWorthIt ? 'lohnt sich' : 'lohnt sich eher nicht'}.
        </p>
      )}
      <p className="muted">
        KI-Kosten {formatUsd(offer.aiCostUsd)} von max. {formatUsd(AI_COST_CAP_USD)}
      </p>
    </section>
  )
}
