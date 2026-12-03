import { useState } from 'react'
import { formatUsd } from '@shared/ai/cost'
import {
  KA_CONDITIONS,
  KA_PICTURES_MAX,
  kleinanzeigenAd,
  kleinanzeigenAdUrl,
  kleinanzeigenProblems
} from '@shared/kleinanzeigen'
import { ebayPictures } from '@shared/pictureVariant'
import type { Offer } from '@shared/types'
import { api } from '../api'
import { formatDay } from '../format'
import { PictureSet } from '../components/PictureSet'
import type { AiCalls } from '../hooks/useAiCalls'

interface Props {
  offer: Offer
  onChange: (offer: Offer) => void
  /** The wizard's AI calls (Id 37): the picture set may already run when I get here. */
  ai: AiCalls
}

/**
 * Zusammenfassung of an offer made for Kleinanzeigen (Ids 32, 39): what the app types into their
 * form, on one page. The app fills the form in a window; I publish it there myself.
 */
export function KleinanzeigenSummary({ offer, onChange, ai }: Props): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [opened, setOpened] = useState(false)

  const ad = kleinanzeigenAd(offer)
  const problems = kleinanzeigenProblems(offer)
  const proposing = ai.running('pictures')
  const pictureCount = ebayPictures(offer).length
  const published = offer.kleinanzeigen ?? null

  const open = async (): Promise<void> => {
    if (
      published &&
      !window.confirm(
        `Dieses Angebot ist schon bei Kleinanzeigen eingestellt (Anzeige ${published.adId}). Noch eine Anzeige dafür ausfüllen?`
      )
    ) {
      return
    }
    setBusy(true)
    setError(null)
    setOpened(false)
    try {
      await api.openKleinanzeigen(offer.id)
      setOpened(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  // One status line: what is happening, else what went wrong, else what is missing, else where
  // the ad stands. Never two of them at once (Id 9).
  const working = (text: string): React.JSX.Element => (
    <p className="notice busy">
      <span className="spinner" aria-hidden="true" />
      {text}
    </p>
  )
  const status = busy ? (
    working('Bilder werden vorbereitet, Kleinanzeigen öffnet sich …')
  ) : error ? (
    <p className="notice error">{error}</p>
  ) : proposing ? (
    working('Die KI stellt die Bilder zusammen … (etwa 10 Sekunden)')
  ) : problems.length > 0 ? (
    <ul className="notice error problems">
      {problems.map((p) => (
        <li key={p}>{p}</li>
      ))}
    </ul>
  ) : published ? (
    <p className="notice ok">
      Bei Kleinanzeigen eingestellt am {formatDay(new Date(published.publishedAt))} (Anzeige{' '}
      {published.adId}).
    </p>
  ) : opened ? (
    <p className="notice ok">
      Das Formular ist in einem eigenen Fenster geöffnet und wird ausgefüllt. Prüf es dort und klick
      selbst auf „Anzeige aufgeben“; die Anzeigennummer steht danach hier.
    </p>
  ) : (
    <p className="notice ok">Alles da. Die Anzeige kann bei Kleinanzeigen eingestellt werden.</p>
  )

  return (
    <section className="item-step summary">
      <h2>Zusammenfassung</h2>
      <div className="summary-grid">
        <dl>
          <dt>Titel</dt>
          <dd>{ad.title || '–'}</dd>
          <dt>Kategorie</dt>
          <dd>schlägt Kleinanzeigen im Formular vor</dd>
          <dt>Zustand</dt>
          <dd>{KA_CONDITIONS.find((c) => c.id === offer.conditionId)?.name ?? '–'}</dd>
          <dt>Preis</dt>
          <dd>
            {ad.priceEur !== null
              ? `${ad.priceEur} € VB`
              : 'trägst du bei Kleinanzeigen selbst ein'}
          </dd>
          <dt>Übergabe</dt>
          <dd>Nur Abholung</dd>
          <dt>Bilder</dt>
          <dd>
            {pictureCount > KA_PICTURES_MAX
              ? `die ersten ${KA_PICTURES_MAX} von ${pictureCount} (mehr nimmt Kleinanzeigen nicht)`
              : pictureCount}
          </dd>
          <dt>KI-Kosten</dt>
          <dd>{formatUsd(offer.aiCostUsd)}</dd>
        </dl>
        <div>
          <PictureSet offer={offer} onChange={onChange} ai={ai} place="Kleinanzeigen" />
          <div className="description-preview plain">{ad.description}</div>
        </div>
      </div>
      {status}
      <div className="row">
        <button
          className="primary"
          disabled={problems.length > 0 || busy || proposing}
          onClick={() => void open()}
        >
          Bei Kleinanzeigen einstellen …
        </button>
        {published && (
          <button onClick={() => api.openExternal(kleinanzeigenAdUrl(published.adId))}>
            Auf Kleinanzeigen ansehen
          </button>
        )}
        <span className="muted">
          Die App füllt das Formular aus, „Anzeige aufgeben“ klickst du selbst.
        </span>
      </div>
    </section>
  )
}
