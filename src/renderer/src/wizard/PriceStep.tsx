import { useEffect, useRef, useState } from 'react'
import { AI_COST_CAP_USD, formatUsd } from '@shared/ai/cost'
import { priceProblems, requiredPrice } from '@shared/listingChecks'
import {
  DURATIONS,
  type AppConfig,
  type DurationDays,
  type ListingFormat,
  type Offer
} from '@shared/types'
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

/** A price field; empty = null. */
function PriceInput(props: {
  value: number | null
  onChange: (value: number | null) => void
}): React.JSX.Element {
  return (
    <input
      type="number"
      min={1}
      step={1}
      value={props.value ?? ''}
      onChange={(e) => props.onChange(e.target.value === '' ? null : Number(e.target.value))}
    />
  )
}

/** Preis (Ids 7, 34): comps, the AI's proposal, auction or fixed price, the prices, duration. */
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

  const fixed = offer.format === 'fixedPrice'
  // A missing price just keeps "Weiter" off; prices that do not go together are said here.
  const priceError = requiredPrice(offer) !== null ? priceProblems(offer)[0] : undefined
  const proposal = offer.priceProposal
  // One pair of prices for both formats (Id 34): the least I accept and the price to buy at once.
  const setLeast = (value: number | null): void => onChange({ ...offer, startPriceEur: value })
  const setBuyNow = (value: number | null): void => onChange({ ...offer, buyNowPriceEur: value })

  const setDuration = (days: DurationDays): void => {
    onChange({ ...offer, durationDays: days })
    void api.rememberDuration(days)
  }
  // Auction or fixed price with Preisvorschlag (Id 34); preselected for the next offer.
  const setFormat = (format: ListingFormat): void => {
    onChange({ ...offer, format })
    void api.rememberFormat(format).then(onConfig)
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

      <h3>Format und Preis</h3>
      {proposal && (
        <p className="muted">
          KI-Vorschlag: {fixed ? 'Sofort-Kaufen' : 'Startpreis'}{' '}
          {eur(fixed ? proposal.buyNowPriceEur : proposal.startPriceEur)},{' '}
          {fixed ? 'Preisvorschläge ab' : 'Sofort-Kaufen'}{' '}
          {eur(fixed ? proposal.startPriceEur : proposal.buyNowPriceEur)}, geschätzter Marktwert{' '}
          {eur(proposal.marketValueEur)} (alles ohne Versand). {proposal.reasoning}
        </p>
      )}
      <div className="row durations">
        <span>Verkaufen als:</span>
        <label className="row">
          <input
            type="radio"
            name="format"
            checked={!fixed}
            onChange={() => setFormat('auction')}
          />
          Auktion
        </label>
        <label className="row">
          <input
            type="radio"
            name="format"
            checked={fixed}
            onChange={() => setFormat('fixedPrice')}
          />
          Festpreis mit Preisvorschlag
        </label>
        {fixed && (
          <span className="muted">
            (sofort kaufen oder weniger vorschlagen; du antwortest binnen 24 Stunden)
          </span>
        )}
      </div>
      {fixed ? (
        <>
          <label>
            Sofort-Kaufen-Preis in €
            <PriceInput value={offer.buyNowPriceEur} onChange={setBuyNow} />
          </label>
          <label>
            Mindestbetrag für Preisvorschläge in €{' '}
            <span className="muted">
              (kleinere lehnt eBay von selbst ab; leer = jeder Vorschlag kommt zu dir)
            </span>
            <PriceInput value={offer.startPriceEur} onChange={setLeast} />
          </label>
        </>
      ) : (
        <>
          <label>
            Startpreis der Auktion in €
            <PriceInput value={offer.startPriceEur} onChange={setLeast} />
          </label>
          <label>
            Sofort-Kaufen-Preis in €{' '}
            <span className="muted">(leer = ohne; mindestens 30 % über dem Startpreis)</span>
            <PriceInput value={offer.buyNowPriceEur} onChange={setBuyNow} />
          </label>
        </>
      )}
      {priceError && <p className="error">{priceError}</p>}
      {proposal && (
        <button className="link" disabled={busy} onClick={propose}>
          Preis neu vorschlagen lassen
        </button>
      )}
      <h3>Laufzeit</h3>
      {fixed ? (
        <p className="muted">
          Ohne Ende: läuft, bis es verkauft ist oder du es beendest (eBay: „Gültig bis auf
          Widerruf“).
        </p>
      ) : (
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
      )}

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
