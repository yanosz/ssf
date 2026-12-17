import {
  NO_TIER,
  SHIPPING_SLOTS,
  SLOT_FIELD,
  estimateShipping,
  listingShipping,
  slotTiers
} from '@shared/shipping/dhl'
import {
  expectedAuctionEnd,
  handlingDaysFor,
  isoDate,
  parseIsoDate,
  shipByPassed
} from '@shared/shipping/handling'
import type { Offer } from '@shared/types'
import { api } from '../api'
import { eur, formatDay } from '../format'
import { MiniCalendar } from '../components/MiniCalendar'

interface Props {
  offer: Offer
  onChange: (offer: Offer) => void
}

const SLOT_LABEL = {
  cheap: '1. Günstig (Warensendung, Päckchen)',
  dhl: '2. Paket mit DHL (versichert, mit Sendungsverfolgung)',
  hermes:
    '3. Paket mit Hermes (mit Sendungsverfolgung; Paket versichert bis 500 €, Päckchen bis 50 €)'
} as const

/** Versand (Ids 8, 26): size, the shipping options, pickup, and the ship-by calendar. */
export function ShippingStep({ offer, onChange }: Props): React.JSX.Element {
  const today = new Date()
  // A fixed-price listing has no end (Id 34): it can sell on any day until I end it.
  const auctionEnd =
    offer.format === 'fixedPrice' ? null : expectedAuctionEnd(today, offer.durationDays)
  const handlingDays = offer.shipByDate
    ? handlingDaysFor(today, parseIsoDate(offer.shipByDate))
    : null
  const passed = shipByPassed(offer.shipByDate, today)
  const estimate = estimateShipping(offer.dimensionsCm, offer.weightKg)
  const { options, descriptionLine } = listingShipping(offer)
  const parcel = options.find((o) => o.kind === 'parcel')
  const proposal = offer.priceProposal

  return (
    <section className="item-step">
      <h2>Versand</h2>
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
      {SHIPPING_SLOTS.map((slot) => {
        const field = SLOT_FIELD[slot]
        const auto = estimate?.[slot] ?? null
        return (
          <label key={slot}>
            {SLOT_LABEL[slot]}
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
              {slotTiers(slot).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({eur(t.priceEur)}, bis {t.maxKg} kg,{' '}
                  {t.maxLongPlusShortCm !== undefined
                    ? `längste + kürzeste Seite max. ${t.maxLongPlusShortCm} cm`
                    : `max. ${t.maxCm.join(' × ')} cm`}
                  )
                </option>
              ))}
            </select>
          </label>
        )
      })}
      <p>
        {options.length > 0
          ? `Im Angebot: ${options
              .map((o) => `${o.name} ${eur(o.priceEur)}`)
              .join(', ')} und Abholung.`
          : 'Im Angebot: nur Abholung.'}
        {proposal && (
          <span className="muted">
            {' '}
            (KI: Versand {proposal.shippingWorthIt ? 'lohnt sich' : 'lohnt sich eher nicht'})
          </span>
        )}
      </p>
      {parcel && (
        <p className="muted">
          „Paketversand“: Der Käufer zahlt {eur(parcel.priceEur)} und wählt keinen Paketdienst. Du
          entscheidest nach dem Verkauf, mit welchem du schickst (geschätzt:{' '}
          {parcel.tiers.map((t) => `${t.name} ${eur(t.priceEur)}`).join(', ')}).
        </p>
      )}
      {descriptionLine && (
        <p className="muted">
          In die Beschreibung kommt: <em>{descriptionLine}</em>
        </p>
      )}

      <h3>Wann kannst du zur Post?</h3>
      <div className="ship-when">
        <div>
          <p className="muted">
            Das Angebot wird 21 Tage im Voraus geplant, aber rechne damit, dass es ab heute online
            ist: mit Sofort-Kaufen kann es sofort verkauft sein.
          </p>
          <p>
            Frühestmöglicher Verkauf: <strong>{formatDay(today)}</strong> (Sofort-Kaufen)
            <br />
            Spätestmöglicher Verkauf:{' '}
            {auctionEnd ? (
              <>
                <strong>{formatDay(auctionEnd)}</strong> (Auktionsende nach {offer.durationDays}{' '}
                Tagen)
              </>
            ) : (
              <>
                <strong>offen</strong> (Festpreis, läuft bis zum Verkauf)
              </>
            )}
          </p>
          <p className="muted">
            {auctionEnd
              ? 'Klick den Tag, an dem du das Paket abgeben kannst.'
              : 'Klick den Tag, an dem du das Paket abgeben könntest, wenn es heute verkauft würde. Die Bearbeitungszeit daraus gilt für jeden späteren Verkauf genauso.'}
          </p>
          {offer.shipByDate && (
            <p className={handlingDays === null || passed ? 'error' : ''}>
              {passed
                ? `Der gewählte Tag (${formatDay(parseIsoDate(offer.shipByDate))}) ist vorbei; bitte einen neuen wählen.`
                : handlingDays === null
                  ? 'Mehr als 30 Werktage ab heute lässt eBay nicht zu; bitte einen früheren Tag wählen.'
                  : `Versand am ${formatDay(parseIsoDate(offer.shipByDate))}: Bearbeitungszeit ${handlingDays} Werktag${handlingDays === 1 ? '' : 'e'} nach Zahlungseingang.`}
            </p>
          )}
        </div>
        <MiniCalendar
          value={offer.shipByDate}
          marks={{
            [isoDate(today)]: 'Frühestmöglicher Verkauf (Sofort-Kaufen)',
            ...(auctionEnd
              ? { [isoDate(auctionEnd)]: 'Spätestmöglicher Verkauf (Auktionsende)' }
              : {})
          }}
          onChange={(iso) => {
            onChange({ ...offer, shipByDate: iso })
            void api.rememberShipByDate(iso)
          }}
        />
      </div>
    </section>
  )
}
