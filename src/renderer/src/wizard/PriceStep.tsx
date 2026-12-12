import { AI_COST_CAP_USD, formatAiCost, formatUsd } from '@shared/ai/cost'
import { priceProblems, requiredPrice } from '@shared/listingChecks'
import {
  DURATIONS,
  type AppConfig,
  type DurationDays,
  type ListingFormat,
  type Offer
} from '@shared/types'
import { api } from '../api'
import { eur } from '../format'
import type { AiCalls } from '../hooks/useAiCalls'

interface Props {
  offer: Offer
  config: AppConfig
  onConfig: (config: AppConfig) => void
  onChange: (offer: Offer) => void
  /** The wizard's AI calls (Id 37); "Weiter" from Zustand starts the price there (Id 35). */
  ai: AiCalls
}

/** A price field; empty = null. */
export function PriceInput(props: {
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
export function PriceStep({ offer, config, onConfig, onChange, ai }: Props): React.JSX.Element {
  const { lastDurationDays } = config
  const busy = ai.running('price')
  const error = ai.state.price?.error ?? null
  const propose = ai.price

  const forKleinanzeigen = offer.platform === 'kleinanzeigen'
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

      {forKleinanzeigen ? (
        // an ad on Kleinanzeigen (Id 39): one price, offered as "VB"; no format, no duration
        <>
          <h3>Preis der Anzeige</h3>
          {proposal && (
            <p className="muted">
              KI-Vorschlag: geschätzter Marktwert {eur(proposal.marketValueEur)}.{' '}
              {proposal.reasoning}
            </p>
          )}
          <label>
            Preis in € (Verhandlungsbasis){' '}
            <span className="muted">(leer = du trägst ihn bei Kleinanzeigen selbst ein)</span>
            <PriceInput value={offer.buyNowPriceEur} onChange={setBuyNow} />
          </label>
        </>
      ) : (
        <>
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
        </>
      )}

      <div className="row ai-line">
        {!proposal && (
          <button className="primary" disabled={busy} onClick={propose}>
            Preis vorschlagen lassen
          </button>
        )}
        <span className="spacer" />
        <span className="muted">
          KI-Kosten {formatAiCost(offer)} von max. {formatUsd(AI_COST_CAP_USD)}
        </span>
      </div>
    </section>
  )
}
