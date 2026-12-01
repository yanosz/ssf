import { useEffect, useRef, useState } from 'react'
import { AI_COST_CAP_USD, formatUsd } from '@shared/ai/cost'
import { minBuyNow } from '@shared/listingChecks'
import { DURATIONS, type AppConfig, type DurationDays, type Offer } from '@shared/types'
import { api } from '../api'
import { modelChoiceSaved } from '../aiModelSave'
import { ModelChoice } from '../components/ModelChoice'

interface Props {
  offer: Offer
  config: AppConfig
  onConfig: (config: AppConfig) => void
  onChange: (offer: Offer) => void
  /** Entered through "Weiter" without a proposal: start comps and proposal (Id 35). */
  startNow?: boolean
}

function eur(value: number): string {
  return `${value.toFixed(2).replace('.', ',')} €`
}

/** Preis & Versand (Ids 7, 8): comps, AI start price, duration, DHL tier and shipping yes/no. */
export function PriceStep({
  offer,
  config,
  onConfig,
  onChange,
  startNow = false
}: Props): React.JSX.Element {
  const { lastDurationDays } = config
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)

  const propose = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      await modelChoiceSaved()
      onChange(await api.proposePrice(offer.id))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  // Comps and proposal only on a click: "Weiter" into this step or the button below (Id 35).
  useEffect(() => {
    if (!startNow || started.current) return
    started.current = true
    void Promise.resolve().then(propose)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const buyNowTooLow =
    !offer.bestOffer &&
    offer.buyNowPriceEur !== null &&
    offer.startPriceEur !== null &&
    offer.buyNowPriceEur < minBuyNow(offer.startPriceEur)
  const proposal = offer.priceProposal

  const setDuration = (days: DurationDays): void => {
    onChange({ ...offer, durationDays: days })
    void api.rememberDuration(days)
  }
  // Sofort-Kaufen or Preisvorschlag (Id 34); the choice is preselected for the next offer.
  const setBestOffer = (on: boolean): void => {
    onChange({ ...offer, bestOffer: on })
    void api.rememberBestOffer(on).then(onConfig)
  }

  return (
    <section className="item-step">
      <h2>Preis</h2>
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

      <h3>
        Vergleichsangebote auf ebay.de
        {offer.compsQuery && <span className="muted"> – Suche: {offer.compsQuery}</span>}
      </h3>
      {offer.comps.length === 0 ? (
        <p className="muted">
          {proposal ? 'Keine aktiven Vergleichsangebote gefunden.' : 'Noch nicht gesucht.'}
        </p>
      ) : (
        <ul className="comps">
          {offer.comps.map((c) => (
            <li key={c.url} className="row">
              <span className="price">{eur(c.priceEur)}</span>
              <span className="muted shipping">
                {c.shippingEur === undefined
                  ? ''
                  : c.shippingEur === 0
                    ? 'Versand gratis'
                    : `+ ${eur(c.shippingEur)} Versand`}
              </span>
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
          {eur(proposal.marketValueEur)} (beides ohne Versand). {proposal.reasoning}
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
      <div className="row durations">
        <span>Dazu:</span>
        <label className="row">
          <input
            type="radio"
            name="buy-option"
            checked={!offer.bestOffer}
            onChange={() => setBestOffer(false)}
          />
          Sofort-Kaufen
        </label>
        <label className="row">
          <input
            type="radio"
            name="buy-option"
            checked={offer.bestOffer}
            onChange={() => setBestOffer(true)}
          />
          Preisvorschlag
        </label>
        <span className="muted">(eBay lässt bei einer Auktion nur eins von beiden zu)</span>
      </div>
      {offer.bestOffer ? (
        <p className="muted">
          Käufer können mir einen Preis vorschlagen, bis das erste Gebot da ist. Vorschläge unter
          dem Startpreis lehnt eBay von selbst ab.
        </p>
      ) : (
        <label>
          Sofort-Kaufen-Preis in €{' '}
          <span className="muted">(leer = ohne; mindestens 30 % über dem Startpreis)</span>
          <input
            type="number"
            min={1}
            step={1}
            value={offer.buyNowPriceEur ?? ''}
            onChange={(e) =>
              onChange({
                ...offer,
                buyNowPriceEur: e.target.value === '' ? null : Number(e.target.value)
              })
            }
          />
        </label>
      )}
      {buyNowTooLow && (
        <p className="error">
          Sofort-Kaufen muss mindestens {eur(minBuyNow(offer.startPriceEur ?? 0))} sein.
        </p>
      )}
      {proposal && (
        <button className="link" disabled={busy} onClick={propose}>
          Preis neu vorschlagen lassen
        </button>
      )}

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

      <div className="row ai-line">
        {!proposal && (
          <button className="primary" disabled={busy} onClick={propose}>
            Preis vorschlagen lassen
          </button>
        )}
        <ModelChoice task="price" what="die Preisschätzung" config={config} onConfig={onConfig} />
        <span className="spacer" />
        <span className="muted">
          KI-Kosten {formatUsd(offer.aiCostUsd)} von max. {formatUsd(AI_COST_CAP_USD)}
        </span>
      </div>
    </section>
  )
}
