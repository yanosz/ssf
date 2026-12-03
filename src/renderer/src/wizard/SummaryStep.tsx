import { useEffect, useState } from 'react'
import { formatUsd } from '@shared/ai/cost'
import { canBeListed, listingProblems, scheduledStart, shipByProblem } from '@shared/listingChecks'
import {
  kleinanzeigenAdUrl,
  kleinanzeigenPrice,
  kleinanzeigenProblems
} from '@shared/kleinanzeigen'
import { composeDescription } from '@shared/listingText'
import { removeFromSet, takeBackIn } from '@shared/ai/pictures'
import { EBAY_MAX_PICTURES, ebayPictures, isCurrentSet } from '@shared/pictureVariant'
import { offeredTiers } from '@shared/shipping/dhl'
import { handlingDaysFor, parseIsoDate } from '@shared/shipping/handling'
import type { ConditionOption, EbaySet, Offer } from '@shared/types'
import { api } from '../api'
import { eur, formatDay } from '../format'
import { EbayPictureThumbnail } from '../components/EbayPictureThumbnail'
import type { AiCalls } from '../hooks/useAiCalls'
import { useCategoryAspects } from '../hooks/useCategoryAspects'

interface Props {
  offer: Offer
  onChange: (offer: Offer) => void
  /** The wizard's AI calls (Id 37): the picture set may already run when I get here. */
  ai: AiCalls
}

/** What the line about the listing's state on eBay is called, per status (Id 9). */
const STAGE_LABEL: Record<Offer['status'], string> = {
  draft: 'Geplant',
  discarded: 'Geplant',
  ended: 'Geplant',
  deleted: 'Geplant',
  scheduled: 'Geplant',
  live: 'Online',
  sold: 'Verkauft'
}

/** Zusammenfassung (Id 9): everything that goes to eBay, on one page, plus what is missing. */
export function SummaryStep({ offer, onChange, ai }: Props): React.JSX.Element {
  const [conditions, setConditions] = useState<ConditionOption[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** What a finished call has to say beyond its new state, e.g. that eBay had already deleted it. */
  const [note, setNote] = useState<string | null>(null)

  /** Runs a button's call with its status line; an offer that comes back is the new state. */
  const run = async (label: string, call: () => Promise<Offer | void>): Promise<void> => {
    setBusy(label)
    setError(null)
    setNote(null)
    try {
      const saved = await call()
      if (saved) onChange(saved)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }
  // Kleinanzeigen (Id 32): the app fills their form in a window, I publish it there myself.
  const openKleinanzeigen = async (): Promise<void> => {
    if (
      offer.ebay.itemId &&
      !window.confirm(
        'Dieses Angebot ist auch bei eBay angelegt. Wird es an beiden Stellen verkauft, musst du eines zurückziehen. Trotzdem bei Kleinanzeigen einstellen?'
      )
    ) {
      return
    }
    await run('Bilder werden vorbereitet, Kleinanzeigen öffnet sich', () =>
      api.openKleinanzeigen(offer.id)
    )
  }
  // "Jetzt online stellen" (Id 9). A planned listing that eBay no longer has (deleted on ebay.de)
  // comes back as "deleted": then one more question lists it anew, with the pictures uploaded
  // again. A deleted offer goes online the same way.
  const listNowLabel = 'Bilder werden hochgeladen und das Angebot online gestellt'
  const publishNow = async (): Promise<void> => {
    if (
      !window.confirm(
        'Jetzt online stellen? Das Angebot läuft dann sofort und ist für alle sichtbar.'
      )
    )
      return
    if (offer.status === 'deleted') {
      await run(listNowLabel, () => api.publishNow(offer.id))
      return
    }
    let gone = false
    await run('Angebot wird online gestellt', async () => {
      const saved = await api.publishNow(offer.id)
      gone = saved.status === 'deleted'
      return saved
    })
    if (!gone) return
    if (
      window.confirm(
        'Das geplante Angebot gibt es bei eBay nicht mehr (gelöscht). Jetzt neu online stellen?'
      )
    ) {
      await run(listNowLabel, () => api.publishNow(offer.id))
    } else {
      setNote(
        'Das geplante Angebot gibt es bei eBay nicht mehr (gelöscht). Du kannst es hier neu anlegen oder sofort online stellen.'
      )
    }
  }
  const discard = (): Promise<void> =>
    run('Geplantes Angebot wird verworfen', async () => {
      const { offer: saved, alreadyGone } = await api.discardListing(offer.id)
      if (alreadyGone) {
        setNote('Das geplante Angebot war bei eBay schon gelöscht. Es ist jetzt verworfen.')
      }
      return saved
    })
  // the main process notes the ad once I published it in the Kleinanzeigen window
  useEffect(
    () => api.onOfferUpdated((updated) => updated.id === offer.id && onChange(updated)),
    [offer.id, onChange]
  )
  // an offer that does not know eBay's required specifics yet learns them here (Id 5)
  useCategoryAspects(offer, onChange)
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

  // The pictures for eBay (Id 24): the AI composes one set from everything I selected. It starts
  // after a draft round, by "Weiter" into this step or by the button below the pictures (Id 37).
  const proposing = ai.running('pictures')
  const pictureError = ai.state.pictures?.error ?? null
  // nothing of it is on eBay or planned there: the listing can be created, also again (Id 9)
  const editable = canBeListed(offer.status)
  const set = offer.ebaySet ?? null
  const current = isCurrentSet(set, offer.pictureIds)
  const propose = ai.pictures
  const changeSet = (next: EbaySet): void => onChange({ ...offer, ebaySet: next })
  const forEbay = ebayPictures(offer)
  const proposed = set !== null && current && set.use && set.pictures.length > 0
  // a bundle with more pictures than eBay takes: pictures of the same part share an image
  const joined = proposed ? forEbay.filter((spec) => spec.beside && spec.beside.length > 0) : []

  const now = new Date()
  const problems = listingProblems(offer, now)
  // a planned listing whose ship-by day has passed must not go online like that (Id 26)
  const shipByGone = shipByProblem(offer, now)
  const conditionName =
    conditions.find((c) => c.id === offer.conditionId)?.name ?? offer.conditionId
  const tiers = offeredTiers(offer)
  const kleinanzeigenPriceEur = kleinanzeigenPrice(offer)
  const handlingDays = offer.shipByDate
    ? handlingDaysFor(now, parseIsoDate(offer.shipByDate))
    : null

  // One status line for the whole page: what is happening right now, else what went wrong,
  // else what is missing, else that the offer is ready. Never two of them at once.
  const working = (text: string): React.JSX.Element => (
    <p className="notice busy">
      <span className="spinner" aria-hidden="true" />
      {text}
    </p>
  )
  const status = busy ? (
    working(`${busy} …`)
  ) : error ? (
    <p className="notice error">{error}</p>
  ) : note ? (
    <p className="notice ok">{note}</p>
  ) : !editable ? (
    offer.status === 'scheduled' && shipByGone ? (
      <p className="notice error">{shipByGone}</p>
    ) : null
  ) : proposing ? (
    working('Die KI stellt die Bilder für eBay zusammen … (etwa 10 Sekunden)')
  ) : problems.length > 0 ? (
    <ul className="notice error problems">
      {problems.map((p) => (
        <li key={p}>{p}</li>
      ))}
    </ul>
  ) : (
    <p className="notice ok">Alles da. Das Angebot kann bei eBay angelegt werden.</p>
  )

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
          {offer.format === 'fixedPrice' ? (
            <>
              <dt>Festpreis</dt>
              <dd>
                Sofort-Kaufen {offer.buyNowPriceEur !== null ? eur(offer.buyNowPriceEur) : '–'},
                Preisvorschläge{' '}
                {offer.startPriceEur !== null ? `ab ${eur(offer.startPriceEur)}` : 'in jeder Höhe'},
                läuft bis zum Verkauf
              </dd>
            </>
          ) : (
            <>
              <dt>Auktion</dt>
              <dd>
                Start {offer.startPriceEur !== null ? eur(offer.startPriceEur) : '–'}
                {offer.buyNowPriceEur !== null &&
                  `, Sofort-Kaufen ${eur(offer.buyNowPriceEur)}`}, {offer.durationDays} Tage
              </dd>
            </>
          )}
          <dt>Versand</dt>
          <dd>
            {tiers.length > 0
              ? `${tiers.map((t) => `${t.name} ${eur(t.priceEur)}`).join(', ')}, Abholung`
              : 'nur Abholung'}
            {offer.shipByDate &&
              handlingDays !== null &&
              !shipByGone &&
              `; Versand am ${formatDay(parseIsoDate(offer.shipByDate))}, Bearbeitungszeit ${handlingDays} Werktage`}
          </dd>
          <dt>{STAGE_LABEL[offer.status]}</dt>
          <dd>
            {editable
              ? `Wird bei eBay für den ${formatDay(scheduledStart(now))} geplant und ist bis dahin nur für dich sichtbar. Mit „Jetzt online stellen“ geht es sofort online, sonst startet eBay es an dem Tag von selbst.`
              : offer.status === 'scheduled'
                ? `Bei eBay für den ${offer.ebay.scheduledFor ? formatDay(new Date(offer.ebay.scheduledFor)) : '–'} geplant und bis dahin nur für dich sichtbar. Mit „Jetzt online stellen“ geht es sofort online, sonst startet eBay es an dem Tag von selbst.`
                : offer.status === 'live'
                  ? `Seit dem ${offer.ebay.liveSince ? formatDay(new Date(offer.ebay.liveSince)) : '–'} für alle sichtbar.`
                  : 'Bei eBay verkauft.'}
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
                {spec.detail === null && spec.beside && spec.beside.length > 0 && (
                  <span className="picture-caption">
                    {spec.part} ({spec.beside.length + 1} Fotos)
                  </span>
                )}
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
          {editable && !proposing && (
            <p className="muted picture-set-status">
              {proposed
                ? `Vorschlag der KI: ${forEbay.length} ${forEbay.length === 1 ? 'Bild' : 'Bilder'}, zugeschnitten und aufrecht${
                    set.leftOut.length > 0
                      ? `; ${set.leftOut.length} fast gleiche${set.leftOut.length === 1 ? 's' : ''} weggelassen (blass, anklicken zum Verwenden)`
                      : ''
                  }${
                    joined.length > 0
                      ? `; eBay nimmt höchstens ${EBAY_MAX_PICTURES} Bilder, deshalb ${joined.length === 1 ? 'zeigt 1 Bild' : `zeigen ${joined.length} Bilder`} mehrere Fotos desselben Teils nebeneinander`
                      : ''
                  }.`
                : 'Deine Bilder, wie ausgewählt.'}{' '}
              {set !== null && current && (
                <button className="link" onClick={() => changeSet({ ...set, use: !set.use })}>
                  {set.use ? 'Meine Originale verwenden' : 'Vorschlag der KI verwenden'}
                </button>
              )}{' '}
              {offer.pictureIds.length > 0 && !current && (
                <button onClick={() => void propose()}>Bilder zusammenstellen lassen</button>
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
      {status}
      {editable ? (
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
            Bei eBay anlegen (Start {formatDay(scheduledStart(now))})
          </button>
          {offer.status === 'deleted' && (
            <button
              disabled={problems.length > 0 || busy !== null || proposing}
              onClick={() => void publishNow()}
            >
              Jetzt online stellen
            </button>
          )}
          {offer.status === 'discarded' && (
            <span className="muted">Vorher verworfen; neu anlegen möglich.</span>
          )}
          {offer.status === 'ended' && (
            <span className="muted">Bei eBay ohne Verkauf beendet; hier legst du es neu an.</span>
          )}
          {offer.status === 'deleted' && (
            <span className="muted">Bei eBay gelöscht; hier legst du es neu an.</span>
          )}
        </div>
      ) : (
        <div className="row">
          <span>
            {offer.status === 'scheduled'
              ? 'Bei eBay geplant'
              : offer.status === 'sold'
                ? 'Bei eBay verkauft'
                : 'Bei eBay online'}
            {offer.ebay.itemId && <span className="muted"> (Artikel {offer.ebay.itemId})</span>}
          </span>
          {offer.ebay.url && (
            <button onClick={() => api.openExternal(offer.ebay.url!)}>Auf eBay ansehen</button>
          )}
          {offer.status === 'scheduled' && (
            <>
              <button
                className="primary"
                disabled={busy !== null || shipByGone !== null}
                onClick={() => void publishNow()}
              >
                Jetzt online stellen
              </button>
              <button
                className="danger"
                disabled={busy !== null}
                onClick={() =>
                  window.confirm(
                    'Geplantes Angebot bei eBay verwerfen? Das Angebot bleibt in der App.'
                  ) && void discard()
                }
              >
                Verwerfen
              </button>
            </>
          )}
        </div>
      )}
      <div className="row">
        <button
          disabled={kleinanzeigenProblems(offer).length > 0 || busy !== null || proposing}
          onClick={() => void openKleinanzeigen()}
        >
          Bei Kleinanzeigen einstellen …
        </button>
        <span className="muted">
          Nur Abholung
          {kleinanzeigenPriceEur !== null
            ? `, ${kleinanzeigenPriceEur} € VB`
            : ', den Preis trägst du dort ein'}
          . Die App füllt das Formular aus, „Anzeige aufgeben“ klickst du selbst.
        </span>
      </div>
      {offer.kleinanzeigen && (
        <div className="row">
          <span>
            Bei Kleinanzeigen eingestellt
            <span className="muted"> (Anzeige {offer.kleinanzeigen.adId})</span>
          </span>
          <button onClick={() => api.openExternal(kleinanzeigenAdUrl(offer.kleinanzeigen!.adId))}>
            Auf Kleinanzeigen ansehen
          </button>
        </div>
      )}
    </section>
  )
}
