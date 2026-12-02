import { useEffect, useRef, useState } from 'react'
import { AI_COST_CAP_USD } from '@shared/ai/cost'
import { addAiCost } from '@shared/ai/outcomes'
import { applyReview } from '@shared/ai/review'
import type { ListingText, Offer, TextReviewResult } from '@shared/types'
import { api } from '../api'

export interface TextReviewState {
  /** The text as it was sent to the review. */
  text: ListingText
  result: TextReviewResult | null
  error: string | null
}

/**
 * "Text prüfen lassen" (Id 36) in the background: it starts by itself after every draft round
 * (first draft, correction, research) and on the button, with the text as it stands in the
 * fields. I keep working, also in other steps; the proposal waits for my confirmation once it is
 * there. Lives in the wizard, so leaving the Artikel step does not lose it. The cost and
 * "Übernehmen" are applied to the offer as it stands then, never to an older state (Id 37).
 */
export function useTextReview(
  offer: Offer,
  onUpdate: (change: (offer: Offer) => Offer) => void
): {
  review: TextReviewState | null
  running: boolean
  start: () => Promise<void>
  apply: () => void
  discard: () => void
} {
  const [review, setReview] = useState<TextReviewState | null>(null)
  const run = useRef(0)
  const latest = useRef(offer)
  useEffect(() => {
    latest.current = offer
  }, [offer])

  const start = async (): Promise<void> => {
    const current = latest.current
    const text = {
      title: current.title,
      description: current.description.trim(),
      bullets: current.bullets.map((b) => b.trim()).filter(Boolean)
    }
    const runId = ++run.current
    setReview({ text, result: null, error: null })
    try {
      const result = await api.reviewText(current.id, text)
      // the call is paid for even when I discarded it before the answer came
      onUpdate((now) => addAiCost(now, result.costUsd))
      if (run.current === runId) setReview({ text, result, error: null })
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      if (run.current === runId) setReview({ text, result: null, error: message })
    }
  }
  // A new draft round brings new text: review it right away, a running review of the older text
  // is dropped (its cost still counts). Opening an offer that already has drafts starts nothing.
  const rounds = useRef(offer.drafts.length)
  useEffect(() => {
    const now = offer.drafts.length
    const newRound = now > rounds.current
    rounds.current = now
    const current = latest.current
    const hasText = current.description.trim() !== '' || current.bullets.some((b) => b.trim())
    // over the cost cap the call would only fail; the button still says why
    if (newRound && hasText && current.aiCostUsd < AI_COST_CAP_USD) void start()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer.drafts.length])

  const discard = (): void => {
    run.current++
    setReview(null)
  }
  const apply = (): void => {
    const result = review?.result
    if (result) onUpdate((now) => applyReview(now, result.review))
    discard()
  }

  return {
    review,
    running: review !== null && !review.result && !review.error,
    start,
    apply,
    discard
  }
}

/** Whether the fields no longer hold the text the review was asked about. */
export function textChangedSince(text: ListingText, offer: Offer): boolean {
  const bullets = offer.bullets.map((b) => b.trim()).filter(Boolean)
  return (
    offer.description.trim() !== text.description ||
    bullets.length !== text.bullets.length ||
    bullets.some((b, i) => b !== text.bullets[i])
  )
}
