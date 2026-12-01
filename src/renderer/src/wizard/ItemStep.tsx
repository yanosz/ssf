import { useEffect, useRef, useState } from 'react'
import { AI_COST_CAP_USD, formatUsd } from '@shared/ai/cost'
import { TITLE_MAX, isBundle } from '@shared/ai/draft'
import type { ResearchState } from '@shared/api'
import { aiModelLabel } from '@shared/ai/models'
import { applyReview } from '@shared/ai/review'
import type { AppConfig, ListingText, Offer, TextReviewResult } from '@shared/types'
import { api } from '../api'
import { modelChoiceSaved } from '../aiModelSave'
import { ModelChoice } from '../components/ModelChoice'
import { ReviewDialog } from '../components/ReviewDialog'
import { SpellField } from '../components/SpellField'

interface Props {
  offer: Offer
  config: AppConfig
  onConfig: (config: AppConfig) => void
  onChange: (offer: Offer) => void
  /** Entered through "Weiter" with the draft due: start it on the model chosen there (Id 35). */
  startNow?: boolean
}

const CONFIDENCE_LABEL = { low: 'unsicher', medium: 'ziemlich sicher', high: 'sicher' } as const

export function ItemStep({
  offer,
  config,
  onConfig,
  onChange,
  startNow = false
}: Props): React.JSX.Element {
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
  const runDraft = (text: string | null): Promise<void> =>
    run(() => modelChoiceSaved().then(() => api.draftOffer(offer.id, text)))

  useEffect(() => api.onResearchChanged(setResearch), [])
  useEffect(
    () => api.onOfferUpdated((updated) => updated.id === offer.id && onChange(updated)),
    [offer.id, onChange]
  )

  // Only when "Weiter" asked for it; otherwise the button below starts the first draft (Id 35).
  useEffect(() => {
    if (startNow && !started.current) {
      started.current = true
      void runDraft(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const field = (key: 'title' | 'description' | 'categoryPath', value: string): void =>
    onChange({ ...offer, [key]: value })

  // "Text prüfen lassen" (Id 36): the text as it stands in the fields goes to the AI, the
  // proposal waits in a dialog for my confirmation. The ref holds the newest offer, so the cost
  // and "Übernehmen" never write back an older state.
  const [review, setReview] = useState<{
    text: ListingText
    result: TextReviewResult | null
    error: string | null
  } | null>(null)
  const reviewRun = useRef(0)
  const latest = useRef(offer)
  useEffect(() => {
    latest.current = offer
  }, [offer])
  const startReview = async (): Promise<void> => {
    const text = {
      title: offer.title,
      description: offer.description.trim(),
      bullets: offer.bullets.map((b) => b.trim()).filter(Boolean)
    }
    const runId = ++reviewRun.current
    setReview({ text, result: null, error: null })
    try {
      // on the model I picked last, also when I clicked it a moment ago (Id 35)
      await modelChoiceSaved()
      const result = await api.reviewText(offer.id, text)
      // the call is paid for even when I closed the dialog before the answer came
      onChange({ ...latest.current, aiCostUsd: result.aiCostUsd })
      if (reviewRun.current === runId) setReview({ text, result, error: null })
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      if (reviewRun.current === runId) setReview({ text, result: null, error: message })
    }
  }
  const closeReview = (): void => {
    reviewRun.current++
    setReview(null)
  }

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
        <SpellField
          singleLine
          value={offer.title}
          maxLength={TITLE_MAX}
          onChange={(t) => field('title', t)}
        />
      </label>
      <label>
        Beschreibung <span className="muted">(ein Satz, steht über den Stichpunkten)</span>
        <SpellField rows={2} value={offer.description} onChange={(t) => field('description', t)} />
      </label>
      <label>
        Stichpunkte <span className="muted">(alle Details, eine Zeile pro Punkt)</span>
        <SpellField
          rows={6}
          value={offer.bullets.join('\n')}
          onChange={(t) => onChange({ ...offer, bullets: t.split('\n') })}
        />
      </label>
      <label>
        Stimmt was nicht? Korrektur an die KI
        <SpellField
          rows={2}
          placeholder="z.B. Das ist kein Neoprenanzug, sondern ein UV-Schwimmanzug"
          value={feedback}
          onChange={setFeedback}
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
          disabled={busy || (!offer.description.trim() && !offer.bullets.some((b) => b.trim()))}
          title="Die KI prüft Beschreibung und Stichpunkte und schlägt eine knappere Fassung vor. Du entscheidest, ob du sie übernimmst."
          onClick={() => void startReview()}
        >
          Text prüfen lassen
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
          <span className="muted">mit dem KI-Modell darunter</span>
        </div>
      )}
      {review && (
        <ReviewDialog
          text={review.text}
          result={review.result}
          error={review.error}
          onApply={() => {
            if (review.result) onChange(applyReview(latest.current, review.result.review))
            closeReview()
          }}
          onClose={closeReview}
        />
      )}
      <div className="row ai-line">
        <ModelChoice
          task="draft"
          what="den Entwurf und die Prüfung"
          config={config}
          onConfig={onConfig}
        />
        <span className="spacer" />
        <span className="muted">
          {offer.drafts.length} {offer.drafts.length === 1 ? 'Runde' : 'Runden'}
          {lastRound?.model && ` (letzte: ${aiModelLabel(lastRound.model)})`}, KI-Kosten{' '}
          {formatUsd(offer.aiCostUsd)} von max. {formatUsd(AI_COST_CAP_USD)}
        </span>
      </div>
    </section>
  )
}
