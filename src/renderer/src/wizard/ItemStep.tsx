import { useEffect, useState } from 'react'
import { AI_COST_CAP_USD, formatUsd } from '@shared/ai/cost'
import { TITLE_MAX, isBundle } from '@shared/ai/draft'
import type { ResearchState } from '@shared/api'
import { aiModelLabel } from '@shared/ai/models'
import type { Offer } from '@shared/types'
import { api } from '../api'
import type { AiCalls } from '../hooks/useAiCalls'
import type { TextReview, TextReviewStatus } from '../hooks/useTextReview'

interface Props {
  offer: Offer
  onChange: (offer: Offer) => void
  /** The wizard's AI calls (Id 37): the draft runs there, so it survives leaving the step. */
  ai: AiCalls
  /** "Text prüfen lassen" (Id 36), run by the wizard in the background. */
  review: TextReview
}

/** The review button's tooltip per state (Id 36). */
const REVIEW_TITLE: Record<TextReviewStatus, string> = {
  idle: 'Die KI prüft den Text nach jedem Entwurf von selbst im Hintergrund; ist sie fertig, steht es hier. Ein Klick prüft den Text, wie er gerade dasteht, z.B. nach eigenen Änderungen.',
  running:
    'Die KI prüft den Text im Hintergrund; ist sie fertig, steht es hier. Ein Klick öffnet die Prüfung, sobald sie fertig ist, solange du im Schritt Artikel bleibst.',
  ready:
    'Die Textprüfung ist fertig. Ein Klick zeigt den Vorschlag, und du entscheidest, ob du ihn übernimmst.',
  failed: 'Textprüfung fehlgeschlagen: {error}\nEin Klick zeigt den Fehler.'
}

const CONFIDENCE_LABEL = { low: 'unsicher', medium: 'ziemlich sicher', high: 'sicher' } as const

export function ItemStep({ offer, onChange, ai, review }: Props): React.JSX.Element {
  const [feedback, setFeedback] = useState('')
  const [research, setResearch] = useState<ResearchState | null>(null)
  const lastRound = offer.drafts[offer.drafts.length - 1]
  const busy = ai.running('draft')
  const error = ai.state.draft?.error ?? null

  // "Weiter" from Bilder or the button below starts the first draft (Id 35)
  const runDraft = (text: string | null): void =>
    void ai.draft(text).then((worked) => worked && text !== null && setFeedback(''))

  useEffect(() => api.onResearchChanged(setResearch), [])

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
      {offer.barcodeCheck?.ean && isBundle(offer.barcodeCheck) && (
        <p className="muted">
          {(offer.barcodeCheck.more?.length ?? 0) + 1} Strichcodes gelesen (EAN{' '}
          {[offer.barcodeCheck.ean, ...(offer.barcodeCheck.more ?? []).map((m) => m.ean)].join(
            ', '
          )}
          ): mehrere Produkte zusammen, deshalb steht keine EAN bei den Merkmalen.
        </p>
      )}
      {offer.barcodeCheck?.ean && !isBundle(offer.barcodeCheck) && (
        <p className="muted">
          Strichcode gelesen: EAN {offer.barcodeCheck.ean},{' '}
          {offer.barcodeCheck.matches.length === 0
            ? 'bei eBay nennt sie gerade kein Angebot'
            : `${offer.barcodeCheck.matches.length} ${
                offer.barcodeCheck.matches.length === 1 ? 'Angebot' : 'Angebote'
              } bei eBay damit gefunden`}
          . Die EAN steht bei den Merkmalen.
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
          spellCheck
          lang="de"
          value={offer.title}
          maxLength={TITLE_MAX}
          onChange={(e) => field('title', e.target.value)}
        />
      </label>
      <label>
        Beschreibung <span className="muted">(ein Satz, steht über den Stichpunkten)</span>
        <textarea
          spellCheck
          lang="de"
          rows={2}
          value={offer.description}
          onChange={(e) => field('description', e.target.value)}
        />
      </label>
      <label>
        Stichpunkte <span className="muted">(alle Details, eine Zeile pro Punkt)</span>
        <textarea
          spellCheck
          lang="de"
          rows={6}
          value={offer.bullets.join('\n')}
          onChange={(e) => onChange({ ...offer, bullets: e.target.value.split('\n') })}
        />
      </label>
      <label>
        Stimmt was nicht? Korrektur an die KI
        <textarea
          spellCheck
          lang="de"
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
        <button
          disabled={
            review.status === 'idle' &&
            (busy || (!offer.description.trim() && !offer.bullets.some((b) => b.trim())))
          }
          title={REVIEW_TITLE[review.status].replace('{error}', review.review?.error ?? '')}
          onClick={review.click}
        >
          {review.status === 'running' ? (
            <>
              <span className="spinner" aria-hidden="true" />
              {review.armed ? 'Öffnet, sobald fertig …' : 'Text wird geprüft …'}
            </>
          ) : review.status === 'ready' ? (
            <>
              <span className="review-ready" aria-hidden="true">
                ✓
              </span>{' '}
              Textprüfung ansehen
            </>
          ) : review.status === 'failed' ? (
            '⚠ Textprüfung fehlgeschlagen'
          ) : (
            'Text prüfen lassen'
          )}
        </button>
      </div>
      {offer.drafts.length === 0 && !busy && (
        <div className="row">
          <button
            className="primary"
            disabled={offer.pictureIds.length === 0}
            onClick={() => runDraft(null)}
          >
            Entwurf erstellen lassen
          </button>
        </div>
      )}
      <div className="row ai-line">
        <span className="muted">
          {offer.drafts.length} {offer.drafts.length === 1 ? 'Runde' : 'Runden'}
          {lastRound?.model && ` (letzte: ${aiModelLabel(lastRound.model)})`}, KI-Kosten{' '}
          {formatUsd(offer.aiCostUsd)} von max. {formatUsd(AI_COST_CAP_USD)}
        </span>
      </div>
    </section>
  )
}
