import { useEffect, useRef, useState } from 'react'
import { AI_COST_CAP_USD, formatUsd } from '@shared/ai/cost'
import { TITLE_MAX } from '@shared/ai/draft'
import type { ResearchState } from '@shared/api'
import type { Offer } from '@shared/types'
import { api } from '../api'
import { CategoryPicker } from '../components/CategoryPicker'

interface Props {
  offer: Offer
  onChange: (offer: Offer) => void
}

const CONFIDENCE_LABEL = { low: 'unsicher', medium: 'ziemlich sicher', high: 'sicher' } as const

function linesToAspects(text: string): Offer['aspects'] {
  return text
    .split('\n')
    .map((line) => line.split(':'))
    .filter((parts) => parts.length >= 2 && parts[0].trim())
    .map(([name, ...rest]) => ({ name: name.trim(), value: rest.join(':').trim() }))
}

export function ItemStep({ offer, onChange }: Props): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState('')
  const [research, setResearch] = useState<ResearchState | null>(null)
  const started = useRef(false)
  const lastRound = offer.drafts[offer.drafts.length - 1]

  const run = async (call: () => Promise<Offer>): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      onChange(await call())
      setFeedback('')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  const runDraft = (text: string | null): Promise<void> => run(() => api.draftOffer(offer.id, text))

  useEffect(() => api.onResearchChanged(setResearch), [])
  useEffect(
    () => api.onOfferUpdated((updated) => updated.id === offer.id && onChange(updated)),
    [offer.id, onChange]
  )

  // First visit with pictures but no draft yet: identify right away, no extra click.
  useEffect(() => {
    if (!started.current && offer.drafts.length === 0 && offer.pictureIds.length > 0) {
      started.current = true
      void runDraft(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const field = (key: 'title' | 'description' | 'categoryPath', value: string): void =>
    onChange({ ...offer, [key]: value })

  return (
    <section className="item-step">
      <h2>Artikel</h2>
      {busy && <p className="muted">Die KI schaut sich die Bilder an …</p>}
      {research?.busy && (
        <p className="notice busy">
          Die KI liest die Seite aus dem Recherche-Fenster und überarbeitet den Entwurf …
        </p>
      )}
      {research && !research.busy && research.error && (
        <p className="notice error">Übernehmen fehlgeschlagen: {research.error}</p>
      )}
      {research && !research.busy && research.message && (
        <p className="notice ok">
          Seite übernommen, der Entwurf unten ist aktualisiert. Bitte prüfen.
        </p>
      )}
      {error && (
        <p className="error">
          {error}{' '}
          <button className="link" disabled={busy} onClick={() => runDraft(null)}>
            Nochmal
          </button>
        </p>
      )}
      {lastRound && (
        <p>
          <strong>Erkannt:</strong> {offer.identification}{' '}
          <span className="muted">({CONFIDENCE_LABEL[lastRound.draft.confidence]})</span>
        </p>
      )}
      {lastRound && lastRound.draft.questions.length > 0 && (
        <ul className="questions">
          {lastRound.draft.questions.map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ul>
      )}

      <label>
        Titel{' '}
        <span className="muted">
          ({offer.title.length}/{TITLE_MAX})
        </span>
        <input
          value={offer.title}
          maxLength={TITLE_MAX}
          onChange={(e) => field('title', e.target.value)}
        />
      </label>
      <label>
        Stichpunkte <span className="muted">(eine Zeile pro Punkt)</span>
        <textarea
          rows={5}
          value={offer.bullets.join('\n')}
          onChange={(e) => onChange({ ...offer, bullets: e.target.value.split('\n') })}
        />
      </label>
      <label>
        Beschreibung
        <textarea
          rows={3}
          value={offer.description}
          onChange={(e) => field('description', e.target.value)}
        />
      </label>
      <CategoryPicker offer={offer} onChange={onChange} />
      <label>
        Artikelmerkmale <span className="muted">(Name: Wert, eine Zeile pro Merkmal)</span>
        <textarea
          rows={4}
          defaultValue={offer.aspects.map((a) => `${a.name}: ${a.value}`).join('\n')}
          key={offer.drafts.length}
          onBlur={(e) => onChange({ ...offer, aspects: linesToAspects(e.target.value) })}
        />
      </label>
      <p className="muted">
        Geschätzt:{' '}
        {offer.dimensionsCm
          ? `${offer.dimensionsCm.length} × ${offer.dimensionsCm.width} × ${offer.dimensionsCm.height} cm`
          : 'Maße unbekannt'}
        , {offer.weightKg != null ? `${offer.weightKg} kg` : 'Gewicht unbekannt'}
      </p>

      <label>
        Stimmt was nicht? Korrektur an die KI
        <textarea
          rows={2}
          placeholder="z.B. Das ist kein Neoprenanzug, sondern ein UV-Schwimmanzug"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
        />
      </label>
      <div className="row">
        <button
          className="primary"
          disabled={busy || !feedback.trim()}
          onClick={() => runDraft(feedback.trim())}
        >
          Korrigieren
        </button>
        <button disabled={busy} onClick={() => api.openResearch(offer.id)}>
          Online nachschlagen
        </button>
      </div>
      <p className="muted">
        {offer.drafts.length} {offer.drafts.length === 1 ? 'Runde' : 'Runden'}, KI-Kosten{' '}
        {formatUsd(offer.aiCostUsd)} von max. {formatUsd(AI_COST_CAP_USD)}
      </p>
    </section>
  )
}
