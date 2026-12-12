import { useEffect, useState } from 'react'
import { AI_COST_CAP_USD, formatAiCost, formatUsd } from '@shared/ai/cost'
import { TITLE_MAX, isBundle } from '@shared/ai/draft'
import { FINN_TITLE_MAX } from '@shared/finn'
import type { ResearchState } from '@shared/api'
import type { Offer } from '@shared/types'
import { api } from '../api'
import type { AiCalls } from '../hooks/useAiCalls'
import { textsFor } from '../texts'
import type { TextReview } from '../hooks/useTextReview'

interface Props {
  offer: Offer
  onChange: (offer: Offer) => void
  /** The wizard's AI calls (Id 37): the draft runs there, so it survives leaving the step. */
  ai: AiCalls
  /** "Text prüfen lassen" (Id 36), run by the wizard in the background. */
  review: TextReview
}

export function ItemStep({ offer, onChange, ai, review }: Props): React.JSX.Element {
  const [feedback, setFeedback] = useState('')
  const [research, setResearch] = useState<ResearchState | null>(null)
  const lastRound = offer.drafts[offer.drafts.length - 1]
  const busy = ai.running('draft')
  const error = ai.state.draft?.error ?? null
  // German, Norwegian for finn.no (Id 40)
  const texts = textsFor(offer.platform)
  const t = texts.item
  const titleMax = offer.platform === 'finn' ? FINN_TITLE_MAX : TITLE_MAX

  // "Weiter" from Bilder or the button below starts the first draft (Id 35)
  const runDraft = (text: string | null): void =>
    void ai.draft(text).then((worked) => worked && text !== null && setFeedback(''))

  useEffect(() => api.onResearchChanged(setResearch), [])

  const field = (key: 'title' | 'description' | 'categoryPath', value: string): void =>
    onChange({ ...offer, [key]: value })

  return (
    <section className="item-step">
      <h2>{t.heading}</h2>
      {busy && <p className="muted">{t.drafting}</p>}
      {research?.busy && <p className="notice busy">{t.researchBusy}</p>}
      {research && !research.busy && research.error && (
        <p className="notice error">{t.researchFailed(research.error)}</p>
      )}
      {research && !research.busy && research.message && (
        <p className="notice ok">{t.researchDone}</p>
      )}
      {error && (
        <p className="error">
          {error}{' '}
          <button className="link" disabled={busy} onClick={() => runDraft(null)}>
            {t.retry}
          </button>
        </p>
      )}
      {lastRound && (
        <p>
          <strong>{t.recognised}</strong> {offer.identification}{' '}
          <span className="muted">({t.confidence[lastRound.draft.confidence]})</span>
        </p>
      )}
      {offer.barcodeCheck?.ean && isBundle(offer.barcodeCheck) && (
        <p className="muted">
          {t.barcodes(
            (offer.barcodeCheck.more?.length ?? 0) + 1,
            [offer.barcodeCheck.ean, ...(offer.barcodeCheck.more ?? []).map((m) => m.ean)].join(
              ', '
            )
          )}
        </p>
      )}
      {offer.barcodeCheck?.ean && !isBundle(offer.barcodeCheck) && (
        <p className="muted">
          {t.barcode(offer.barcodeCheck.ean, offer.barcodeCheck.matches.length)}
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
        {t.title}{' '}
        <span className="muted">
          ({offer.title.length}/{titleMax})
        </span>
        <input
          spellCheck
          lang={texts.lang}
          value={offer.title}
          maxLength={titleMax}
          onChange={(e) => field('title', e.target.value)}
        />
      </label>
      <label>
        {t.description} <span className="muted">{t.descriptionHint}</span>
        <textarea
          spellCheck
          lang={texts.lang}
          rows={2}
          value={offer.description}
          onChange={(e) => field('description', e.target.value)}
        />
      </label>
      <label>
        {t.bullets} <span className="muted">{t.bulletsHint}</span>
        <textarea
          spellCheck
          lang={texts.lang}
          rows={6}
          value={offer.bullets.join('\n')}
          onChange={(e) => onChange({ ...offer, bullets: e.target.value.split('\n') })}
        />
      </label>
      <label>
        {t.correction}
        <textarea
          spellCheck
          lang={texts.lang}
          rows={2}
          placeholder={t.correctionPlaceholder}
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
          {t.correct}
        </button>
        <button disabled={busy} onClick={() => api.openResearch(offer.id)}>
          {t.research}
        </button>
        <button
          disabled={
            review.status === 'idle' &&
            (busy || (!offer.description.trim() && !offer.bullets.some((b) => b.trim())))
          }
          title={
            review.status === 'failed'
              ? t.reviewTitle.failed(review.review?.error ?? '')
              : t.reviewTitle[review.status]
          }
          onClick={review.click}
        >
          {review.status === 'running' ? (
            <>
              <span className="spinner" aria-hidden="true" />
              {review.armed ? t.reviewArmed : t.reviewRunning}
            </>
          ) : review.status === 'ready' ? (
            <>
              <span className="review-ready" aria-hidden="true">
                ✓
              </span>{' '}
              {t.reviewView}
            </>
          ) : review.status === 'failed' ? (
            t.reviewFailed
          ) : (
            t.reviewStart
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
            {texts.wizard.start.draft}
          </button>
        </div>
      )}
      <div className="row ai-line">
        <span className="muted">
          {t.rounds(offer.drafts.length)}
          {lastRound?.model && t.lastModel(texts.modelLabel(lastRound.model))},{' '}
          {texts.aiCost(formatAiCost(offer), formatUsd(AI_COST_CAP_USD))}
        </span>
      </div>
    </section>
  )
}
