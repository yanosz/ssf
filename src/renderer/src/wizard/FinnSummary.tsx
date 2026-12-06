import { useState } from 'react'
import { formatUsd } from '@shared/ai/cost'
import { FINN_CONDITIONS, FINN_PACKAGE_SIZES, finnAd, finnAdUrl, finnProblems } from '@shared/finn'
import { ebayPictures } from '@shared/pictureVariant'
import type { Offer } from '@shared/types'
import { api } from '../api'
import { errorText, formatDay, kr } from '../format'
import { PictureSet } from '../components/PictureSet'
import type { AiCalls } from '../hooks/useAiCalls'

interface Props {
  offer: Offer
  onChange: (offer: Offer) => void
  /** The wizard's AI calls (Id 37): the picture set may already run when I get here. */
  ai: AiCalls
}

/**
 * Oppsummering of an offer made for finn.no (Id 40), in Norwegian: what the app types into
 * FINN's form, on one page. The app fills the form in a window; I order the ad there myself.
 */
export function FinnSummary({ offer, onChange, ai }: Props): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [opened, setOpened] = useState(false)

  const ad = finnAd(offer)
  const problems = finnProblems(offer)
  const proposing = ai.running('pictures')
  const pictureCount = ebayPictures(offer).length
  const onFinn = offer.finn ?? null
  const size = FINN_PACKAGE_SIZES.find((s) => s.id === ad.packageSize)

  const open = async (): Promise<void> => {
    // one ad per offer on FINN: a second click opens the same one and types over it (Id 40)
    if (
      onFinn &&
      !window.confirm(
        `Annonsen finnes allerede på FINN (FINN-kode ${onFinn.finnkode}). Vil du åpne den igjen? Appen skriver over det som står der nå.`
      )
    ) {
      return
    }
    setBusy(true)
    setError(null)
    setOpened(false)
    try {
      await api.openFinn(offer.id)
      setOpened(true)
    } catch (e) {
      setError(errorText(e))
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
    working('Bildene gjøres klare, og finn.no åpnes …')
  ) : error ? (
    <p className="notice error">{error}</p>
  ) : proposing ? (
    working('KI-en setter sammen bildene … (omtrent 10 sekunder)')
  ) : problems.length > 0 ? (
    <ul className="notice error problems">
      {problems.map((p) => (
        <li key={p}>{p}</li>
      ))}
    </ul>
  ) : opened ? (
    <p className="notice ok">
      Skjemaet til FINN er åpent i et eget vindu og fylles ut. Det har tre sider: sjekk hver av dem
      og klikk selv «Gå videre». Appen velger kategori med FINNs assistent, pakkestørrelse og
      «Basis»; annonsen bestiller du selv på siste side.
    </p>
  ) : onFinn?.publishedAt ? (
    <p className="notice ok">
      Lagt ut på finn.no {formatDay(new Date(onFinn.publishedAt), 'nb-NO')} (FINN-kode{' '}
      {onFinn.finnkode}).
    </p>
  ) : onFinn ? (
    <p className="notice ok">
      Utkast på FINN siden {formatDay(new Date(onFinn.openedAt), 'nb-NO')} (FINN-kode{' '}
      {onFinn.finnkode}). Du legger det ut selv i FINNs vindu.
    </p>
  ) : (
    <p className="notice ok">Alt er klart. Annonsen kan legges ut på finn.no.</p>
  )

  return (
    <section className="item-step summary">
      <h2>Oppsummering</h2>
      <div className="summary-grid">
        <dl>
          <dt>Tittel</dt>
          <dd>{ad.title || '–'}</dd>
          <dt>Kategori</dt>
          <dd>foreslår FINNs assistent i skjemaet</dd>
          <dt>Tilstand</dt>
          <dd>{FINN_CONDITIONS.find((c) => c.id === ad.condition)?.name ?? '–'}</dd>
          <dt>Pris</dt>
          <dd>{ad.priceNok !== null ? kr(ad.priceNok) : 'skriver du inn selv på FINN'}</dd>
          <dt>Overlevering</dt>
          <dd>
            {ad.handover === 'pickup'
              ? 'Må hentes'
              : size
                ? `Fiks ferdig (${size.label}) eller hentes`
                : 'Fiks ferdig, uten pakkestørrelse'}
          </dd>
          <dt>Bilder</dt>
          <dd>{pictureCount}</dd>
          {onFinn && (
            <>
              <dt>FINN-kode</dt>
              <dd>{onFinn.finnkode}</dd>
            </>
          )}
          <dt>KI-kostnader</dt>
          <dd>{formatUsd(offer.aiCostUsd)}</dd>
        </dl>
        <div>
          <PictureSet offer={offer} onChange={onChange} ai={ai} place="finn.no" />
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
          {busy ? (
            <>
              <span className="spinner" aria-hidden="true" />
              Åpner finn.no …
            </>
          ) : (
            'Legg ut på finn.no …'
          )}
        </button>
        {onFinn && (
          <button onClick={() => api.openExternal(finnAdUrl(onFinn.finnkode))}>
            Se på finn.no
          </button>
        )}
        <span className="muted">Appen fyller ut skjemaet; annonsen bestiller du selv.</span>
      </div>
    </section>
  )
}
