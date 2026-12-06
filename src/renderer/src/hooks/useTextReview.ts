import { useEffect, useRef, useState } from 'react'
import { AI_COST_CAP_USD } from '@shared/ai/cost'
import { addAiCost } from '@shared/ai/outcomes'
import { applyReview } from '@shared/ai/review'
import type { ListingText, Offer, TextReviewResult } from '@shared/types'
import { api } from '../api'
import { errorText } from '../format'

interface TextReviewState {
  /** The text as it was sent to the review. */
  text: ListingText
  result: TextReviewResult | null
  error: string | null
}

/**
 * What the review button in Artikel shows (Id 36): no review (or one whose text I edited since
 * it started, once its answer is there), one that runs, one ready to look at, one that failed.
 */
export type TextReviewStatus = 'idle' | 'running' | 'ready' | 'failed'

/**
 * "Text prüfen lassen" (Id 36) in the background: it starts by itself after every draft round
 * (first draft, correction, research) and on the button, with the text as it stands in the
 * fields. I keep working, also in other steps. The dialog never opens by itself: the button
 * shows when the answer is there, and a click on the running button ("armed") opens it as soon
 * as it comes, unless I left Artikel or edited the text meanwhile. Lives in the wizard, so
 * leaving the Artikel step does not lose it. The cost and "Übernehmen" are applied to the offer
 * as it stands then, never to an older state (Id 37).
 */
export function useTextReview(
  offer: Offer,
  onUpdate: (change: (offer: Offer) => Offer) => void
): {
  review: TextReviewState | null
  status: TextReviewStatus
  /** A click on the running button: open the dialog once the answer is there. */
  armed: boolean
  /** The dialog is shown. */
  open: boolean
  /** The button: start a review, arm the running one, or open the one that is there. */
  click: () => void
  /** Leaving Artikel: a review that is there by then waits in the button. */
  disarm: () => void
  apply: () => void
  discard: () => void
} {
  const [review, setReview] = useState<TextReviewState | null>(null)
  const [open, setOpen] = useState(false)
  // a state for the button's label and a ref for the answer that comes later
  const [armed, setArmedState] = useState(false)
  const armedRef = useRef(false)
  const setArmed = (value: boolean): void => {
    armedRef.current = value
    setArmedState(value)
  }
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
    // a newer review drops the older one, its arming included
    setReview({ text, result: null, error: null })
    setOpen(false)
    setArmed(false)
    try {
      const result = await api.reviewText(current.id, text)
      // the call is paid for even when I discarded it before the answer came
      onUpdate((now) => addAiCost(now, result.costUsd))
      if (run.current !== runId) return
      setReview({ text, result, error: null })
      // armed: open, unless I edited the text meanwhile (then the result is dropped)
      if (armedRef.current) {
        setArmed(false)
        if (!textChangedSince(text, latest.current)) setOpen(true)
      }
    } catch (e) {
      const message = errorText(e)
      if (run.current !== runId) return
      setReview({ text, result: null, error: message })
      if (armedRef.current) {
        setArmed(false)
        setOpen(true)
      }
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

  // a result for text I edited since is dropped: the button offers a new review instead
  const status: TextReviewStatus = !review
    ? 'idle'
    : review.error
      ? 'failed'
      : !review.result
        ? 'running'
        : textChangedSince(review.text, offer)
          ? 'idle'
          : 'ready'

  const discard = (): void => {
    run.current++
    setReview(null)
    setOpen(false)
    setArmed(false)
  }
  const apply = (): void => {
    const result = review?.result
    if (result) onUpdate((now) => applyReview(now, result.review))
    discard()
  }
  const click = (): void => {
    if (status === 'idle') void start()
    else if (status === 'running') setArmed(true)
    else setOpen(true)
  }

  return {
    review,
    status,
    armed,
    open,
    click,
    disarm: () => setArmed(false),
    apply,
    discard
  }
}

export type TextReview = ReturnType<typeof useTextReview>

/** Whether the fields no longer hold the text the review was asked about. */
export function textChangedSince(text: ListingText, offer: Offer): boolean {
  const bullets = offer.bullets.map((b) => b.trim()).filter(Boolean)
  return (
    offer.description.trim() !== text.description ||
    bullets.length !== text.bullets.length ||
    bullets.some((b, i) => b !== text.bullets[i])
  )
}
