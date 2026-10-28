import { useEffect, useRef, useState } from 'react'
import { AI_COST_CAP_USD, formatUsd } from '@shared/ai/cost'
import { NO_TIER, estimateShipping, resolveTier } from '@shared/shipping/dhl'
import {
  expectedAuctionEnd,
  handlingDaysFor,
  isoDate,
  parseIsoDate
} from '@shared/shipping/handling'
import { DHL_TIERS } from '@shared/shipping/dhlPrices'
import { DURATIONS, type DurationDays, type Offer } from '@shared/types'
import { api } from '../api'
import { MiniCalendar } from '../components/MiniCalendar'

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

  const buyNowTooLow =
    offer.buyNowPriceEur !== null &&
    offer.startPriceEur !== null &&
    offer.buyNowPriceEur < Math.ceil(offer.startPriceEur * 1.3)
  const auctionEnd = expectedAuctionEnd(new Date(), offer.durationDays)
  const auctionEndIso = isoDate(auctionEnd)
  const handlingDays = offer.shipByDate
    ? handlingDaysFor(auctionEnd, parseIsoDate(offer.shipByDate))
    : null
  const shipByBeforeEnd = offer.shipByDate !== null && offer.shipByDate < auctionEndIso
  const estimate = estimateShipping(offer.dimensionsCm, offer.weightKg)
  const cheapTier = resolveTier(offer.shippingCheapTierId, estimate, 'cheap')
  const insuredTier = resolveTier(offer.shippingInsuredTierId, estimate, 'insured')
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
      <label>
        Sofort-Kaufen-Preis in €{' '}
        <span className="muted">
          (leer = ohne; eBay verlangt mindestens 30 % über dem Startpreis)
        </span>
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
      {buyNowTooLow && (
        <p className="error">
          Sofort-Kaufen muss mindestens {eur(Math.ceil((offer.startPriceEur ?? 0) * 1.3))} sein.
        </p>
      )}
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
      <div className="row dims">
        <span className="muted">
          Artikelmaße (L × B × H, cm) und Gewicht (kg), Schätzung der KI, korrigierbar:
        </span>
        {(['length', 'width', 'height'] as const).map((key) => (
          <input
            key={key}
            type="number"
            min={0}
            step={1}
            value={offer.dimensionsCm?.[key] ?? ''}
            onChange={(e) => {
              const dims = offer.dimensionsCm ?? { length: 0, width: 0, height: 0 }
              onChange({ ...offer, dimensionsCm: { ...dims, [key]: Number(e.target.value) } })
            }}
          />
        ))}
        <input
          type="number"
          min={0}
          step={0.1}
          value={offer.weightKg ?? ''}
          onChange={(e) =>
            onChange({ ...offer, weightKg: e.target.value === '' ? null : Number(e.target.value) })
          }
        />
      </div>
      <p className="muted">
        {estimate
          ? `Karton ca. ${estimate.box.lengthCm} × ${estimate.box.widthCm} × ${estimate.box.heightCm} cm (Artikelmaße plus 10 cm je Seite).`
          : 'Maße oder Gewicht unbekannt, Versandarten bitte von Hand wählen.'}
      </p>
      {(['cheap', 'insured'] as const).map((kind) => {
        const field = kind === 'cheap' ? 'shippingCheapTierId' : 'shippingInsuredTierId'
        const auto = estimate?.[kind] ?? null
        return (
          <label key={kind}>
            {kind === 'cheap'
              ? '1. Günstig, ohne Versicherung und Sendungsverfolgung'
              : '2. Versichert mit Sendungsverfolgung (DHL Paket)'}
            <select
              value={offer[field] ?? ''}
              onChange={(e) => onChange({ ...offer, [field]: e.target.value || null })}
            >
              <option value="">
                {auto
                  ? `automatisch: ${auto.name} (${eur(auto.priceEur)})`
                  : 'automatisch: passt in keine Stufe, nicht anbieten'}
              </option>
              <option value={NO_TIER}>nicht anbieten</option>
              {DHL_TIERS.filter((t) => t.kind === kind).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({eur(t.priceEur)}, bis {t.maxKg} kg, max. {t.maxCm.join(' × ')} cm)
                </option>
              ))}
            </select>
          </label>
        )
      })}
      <p>
        {cheapTier || insuredTier
          ? `Im Angebot: ${[cheapTier, insuredTier]
              .filter((t): t is NonNullable<typeof t> => t !== null)
              .map((t) => `${t.name} ${eur(t.priceEur)}`)
              .join(', ')} und Abholung.`
          : 'Im Angebot: nur Abholung.'}
      </p>
      {proposal && (
        <p className="muted">
          KI-Einschätzung: Versand{' '}
          {proposal.shippingWorthIt ? 'lohnt sich' : 'lohnt sich eher nicht'}.
        </p>
      )}

      <h3>Wann kannst du zur Post?</h3>
      <p className="muted">
        Bei Start heute endet die Auktion am{' '}
        {auctionEnd.toLocaleDateString('de-DE', {
          weekday: 'short',
          day: 'numeric',
          month: 'numeric'
        })}
        . Klick den Tag, an dem du das Paket abgibst; daraus wird die Bearbeitungszeit, die eBay dem
        Käufer anzeigt.
      </p>
      <MiniCalendar
        value={offer.shipByDate}
        marks={{ [auctionEndIso]: 'Voraussichtliches Auktionsende' }}
        onChange={(iso) => onChange({ ...offer, shipByDate: iso })}
      />
      {offer.shipByDate && handlingDays !== null && (
        <p className={shipByBeforeEnd ? 'error' : 'muted'}>
          {shipByBeforeEnd
            ? 'Dieser Tag liegt vor dem Auktionsende; bitte einen späteren Tag wählen.'
            : `Versand am ${parseIsoDate(offer.shipByDate).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}: Bearbeitungszeit ${handlingDays} Werktag${handlingDays === 1 ? '' : 'e'} nach Zahlungseingang.`}
        </p>
      )}
      <p className="muted">
        KI-Kosten {formatUsd(offer.aiCostUsd)} von max. {formatUsd(AI_COST_CAP_USD)}
      </p>
    </section>
  )
}
