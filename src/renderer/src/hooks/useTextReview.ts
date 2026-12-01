import { useEffect, useRef, useState } from 'react'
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
 * "Text prüfen lassen" (Id 36) in the background: the click sends the text as it stands in the
 * fields and I keep working, also in other steps; the proposal waits for my confirmation once it
 * is there. Lives in the wizard, so leaving the Artikel step does not lose it. The ref holds the
 * newest offer, so the cost and "Übernehmen" never write back an older state.
 */
export function useTextReview(
  offer: Offer,
  onChange: (offer: Offer) => void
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
      onChange({ ...latest.current, aiCostUsd: result.aiCostUsd })
      if (run.current === runId) setReview({ text, result, error: null })
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      if (run.current === runId) setReview({ text, result: null, error: message })
    }
  }
  const discard = (): void => {
    run.current++
    setReview(null)
  }
  const apply = (): void => {
    if (review?.result) onChange(applyReview(latest.current, review.result.review))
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
