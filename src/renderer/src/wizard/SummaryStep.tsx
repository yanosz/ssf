import { useEffect, useRef, useState } from 'react'
import { formatUsd } from '@shared/ai/cost'
import { listingProblems, scheduledStart } from '@shared/listingChecks'
import { composeDescription } from '@shared/listingText'
import { removeFromSet, takeBackIn } from '@shared/ai/pictures'
import { ebayPictures, isCurrentSet } from '@shared/pictureVariant'
import { estimateShipping, resolveTier } from '@shared/shipping/dhl'
import { handlingDaysFor, parseIsoDate } from '@shared/shipping/handling'
import type { ConditionOption, EbaySet, Offer } from '@shared/types'
import { api } from '../api'
import { EbayPictureThumbnail } from '../components/EbayPictureThumbnail'

interface Props {
  offer: Offer
  onChange: (offer: Offer) => void
}

function eur(value: number): string {
  return `${value.toFixed(2).replace('.', ',')} €`
}

function fmt(date: Date): string {
  return date.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' })
}

/** Zusammenfassung (Id 9): everything that goes to eBay, on one page, plus what is missing. */
export function SummaryStep({ offer, onChange }: Props): React.JSX.Element {
  const [conditions, setConditions] = useState<ConditionOption[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const run = async (label: string, call: () => Promise<Offer>): Promise<void> => {
    setBusy(label)
    setError(null)
    try {
      onChange(await call())
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }
  const categoryId = offer.ebayCategory?.id
  useEffect(() => {
    if (!categoryId) return
    let active = true
    api
      .getConditions(categoryId)
      .then((list) => active && setConditions(list))
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [categoryId])

  // The pictures for eBay (Id 24): the AI composes one set from everything I selected. Asked
  // for by itself when I get here and there is no proposal for the current selection yet.
  const [proposing, setProposing] = useState(false)
  const [pictureError, setPictureError] = useState<string | null>(null)
  const editable = offer.status === 'draft' || offer.status === 'discarded'
  const set = offer.ebaySet ?? null
  const current = isCurrentSet(set, offer.pictureIds)
  const selectionKey = [...offer.pictureIds].sort().join(',')
  const askedFor = useRef<string | null>(null)
  const propose = async (): Promise<void> => {
    setProposing(true)
    setPictureError(null)
    try {
      onChange(await api.proposePictures(offer.id))
    } catch (e) {
      setPictureError(e instanceof Error ? e.message : String(e))
    } finally {
      setProposing(false)
    }
  }
  useEffect(() => {
    if (!editable || current || offer.pictureIds.length === 0) return
    if (askedFor.current === selectionKey) return
    askedFor.current = selectionKey
    void propose()
    // only the selection decides whether a new proposal is due
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectionKey, current, editable])
  const changeSet = (next: EbaySet): void => onChange({ ...offer, ebaySet: next })
  const forEbay = ebayPictures(offer)
  const proposed = set !== null && current && set.use && set.pictures.length > 0

  const now = new Date()
  const problems = listingProblems(offer)
  const conditionName =
    conditions.find((c) => c.id === offer.conditionId)?.name ?? offer.conditionId
  const estimate = estimateShipping(offer.dimensionsCm, offer.weightKg)
  const tiers = [
    resolveTier(offer.shippingCheapTierId, estimate, 'cheap'),
    resolveTier(offer.shippingInsuredTierId, estimate, 'insured')
  ].filter((t): t is NonNullable<typeof t> => t !== null)
  const handlingDays = offer.shipByDate
    ? handlingDaysFor(now, parseIsoDate(offer.shipByDate))
    : null

  return (
    <section className="item-step summary">
      <h2>Zusammenfassung</h2>
      <div className="summary-grid">
        <dl>
          <dt>Titel</dt>
          <dd>{offer.title || '–'}</dd>
          <dt>Kategorie</dt>
          <dd>{offer.ebayCategory?.path ?? '–'}</dd>
          <dt>Zustand</dt>
          <dd>{conditionName ?? '–'}</dd>
          <dt>Auktion</dt>
          <dd>
            Start {offer.startPriceEur !== null ? eur(offer.startPriceEur) : '–'}
            {offer.buyNowPriceEur !== null && `, Sofort-Kaufen ${eur(offer.buyNowPriceEur)}`},{' '}
            {offer.durationDays} Tage
          </dd>
          <dt>Versand</dt>
          <dd>
            {tiers.length > 0
              ? `${tiers.map((t) => `${t.name} ${eur(t.priceEur)}`).join(', ')}, Abholung`
              : 'nur Abholung'}
            {offer.shipByDate &&
              handlingDays !== null &&
              `; Versand am ${fmt(parseIsoDate(offer.shipByDate))}, Bearbeitungszeit ${handlingDays} Werktage`}
          </dd>
          <dt>Geplant</dt>
          <dd>
            Wird bei eBay für den {fmt(scheduledStart(now))} geplant und ist bis dahin nur für dich
            sichtbar; online geht es erst mit „Jetzt online stellen“.
          </dd>
          <dt>KI-Kosten</dt>
          <dd>{formatUsd(offer.aiCostUsd)}</dd>
        </dl>
        <div>
          <ul className="summary-pictures">
            {forEbay.map((spec, i) => (
              <li key={JSON.stringify(spec)} className={i === 0 ? 'hero' : ''}>
                <EbayPictureThumbnail spec={spec} />
                {spec.detail !== null && <span className="picture-caption">{spec.detail}</span>}
                {proposed && editable && forEbay.length > 1 && (
                  <button
                    className="remove"
                    title="Dieses Bild nicht verwenden"
                    onClick={() => changeSet(removeFromSet(set, i))}
                  >
                    ×
                  </button>
                )}
              </li>
            ))}
            {proposed &&
              editable &&
              set.leftOut.map((entry, i) => (
                <li
                  key={`out-${JSON.stringify(entry.picture)}`}
                  className="left-out"
                  title={`Weggelassen: ${entry.reason}. Anklicken, um es doch zu verwenden.`}
                  onClick={() => changeSet(takeBackIn(set, i))}
                >
                  <EbayPictureThumbnail spec={entry.picture} />
                  <span className="add">+</span>
                </li>
              ))}
          </ul>
          {editable && proposing && (
            <p className="notice busy">
              <span className="spinner" aria-hidden="true" />
              Die KI stellt die Bilder für eBay zusammen … (etwa 10 Sekunden)
            </p>
          )}
          {editable && !proposing && (
            <p className="muted picture-set-status">
              {proposed
                ? `Vorschlag der KI: ${forEbay.length} ${forEbay.length === 1 ? 'Bild' : 'Bilder'}, zugeschnitten und aufrecht${
                    set.leftOut.length > 0
                      ? `; ${set.leftOut.length} fast gleiche${set.leftOut.length === 1 ? 's' : ''} weggelassen (blass, anklicken zum Verwenden)`
                      : ''
                  }.`
                : 'Deine Bilder, wie ausgewählt.'}{' '}
              {set !== null && current && (
                <button className="link" onClick={() => changeSet({ ...set, use: !set.use })}>
                  {set.use ? 'Meine Originale verwenden' : 'Vorschlag der KI verwenden'}
                </button>
              )}{' '}
              {offer.pictureIds.length > 0 && (
                <button className="link" onClick={() => void propose()}>
                  Neu vorschlagen
                </button>
              )}
            </p>
          )}
          {pictureError && (
            <p className="notice error">
              Der Bildvorschlag hat nicht geklappt ({pictureError}). Ohne ihn gehen deine Bilder
              unverändert zu eBay.
            </p>
          )}
          <div
            className="description-preview"
            dangerouslySetInnerHTML={{ __html: composeDescription(offer) }}
          />
        </div>
      </div>
      {problems.length > 0 ? (
        <ul className="notice error problems">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : (
        <p className="notice ok">Alles da. Das Angebot kann bei eBay angelegt werden.</p>
      )}
      {busy && (
        <p className="notice busy">
          <span className="spinner" aria-hidden="true" />
          {busy} …
        </p>
      )}
      {error && <p className="notice error">{error}</p>}
      {offer.status === 'draft' || offer.status === 'discarded' ? (
        <div className="row">
          <button
            className="primary"
            disabled={problems.length > 0 || busy !== null || proposing}
            onClick={() =>
              run('Bilder werden hochgeladen und das Angebot bei eBay angelegt', () =>
                api.createListing(offer.id)
              )
            }
          >
            Bei eBay anlegen (Start {fmt(scheduledStart(now))})
          </button>
          {offer.status === 'discarded' && (
            <span className="muted">Vorher verworfen; neu anlegen möglich.</span>
          )}
        </div>
      ) : (
        <div className="row">
          <span>
            {offer.status === 'scheduled' ? 'Bei eBay geplant' : 'Bei eBay online'}
            {offer.ebay.itemId && <span className="muted"> (Artikel {offer.ebay.itemId})</span>}
          </span>
          {offer.ebay.url && (
            <button onClick={() => api.openExternal(offer.ebay.url!)}>Auf eBay ansehen</button>
          )}
          {offer.status === 'scheduled' && (
            <>
              <button
                className="primary"
                disabled={busy !== null}
                onClick={() =>
                  window.confirm(
                    'Jetzt online stellen? Die Auktion läuft dann sofort und ist für alle sichtbar.'
                  ) && run('Angebot wird online gestellt', () => api.publishNow(offer.id))
                }
              >
                Jetzt online stellen
              </button>
              <button
                className="danger"
                disabled={busy !== null}
                onClick={() =>
                  window.confirm(
                    'Geplantes Angebot bei eBay verwerfen? Das Angebot bleibt in der App.'
                  ) && run('Geplantes Angebot wird verworfen', () => api.discardListing(offer.id))
                }
              >
                Verwerfen
              </button>
            </>
          )}
        </div>
      )}
    </section>
  )
}
