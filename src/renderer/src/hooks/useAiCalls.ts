import { useEffect, useRef, useState } from 'react'
import { AI_COST_CAP_USD } from '@shared/ai/cost'
import { dueAiTask, type StepAiTask } from '@shared/ai/due'
import {
  applyDetailsOutcome,
  applyDraftOutcome,
  applyPicturesOutcome,
  applyPriceOutcome
} from '@shared/ai/outcomes'
import { canBeListed } from '@shared/listingChecks'
import type { Offer } from '@shared/types'
import { api } from '../api'

interface AiCallState {
  running: boolean
  /** Why the last run failed, in plain German; for category and specifics also a failed fill. */
  error: string | null
  /** Category and specifics: the run fills the specifics of the category I have. */
  fillOnly?: boolean
}

export interface AiCalls {
  state: Partial<Record<StepAiTask, AiCallState>>
  running: (task: StepAiTask) => boolean
  /** A draft round (Id 19); resolves true when it worked. */
  draft: (feedback: string | null) => Promise<boolean>
  /** Category (unless I picked one) and its specifics (Ids 5, 35). */
  details: () => void
  /** Only the specifics of the category I have (Id 5). */
  aspects: () => void
  price: () => void
  pictures: () => void
  /** Starts what "Weiter" starts for a step (Id 35). */
  start: (task: StepAiTask) => void
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/**
 * The AI calls of the wizard's steps and whether they run (Id 37). They live in the wizard, not
 * in the steps, so a call started in the background and the step that shows it are one thing:
 * a step entered while its call runs shows that, and nothing starts twice. Results are applied
 * to the offer as it stands when they come (`onUpdate`), also after leaving the step or the
 * wizard. After every new draft round, category and specifics and the picture set start by
 * themselves, next to the text review (useTextReview).
 */
export function useAiCalls(
  offer: Offer,
  onUpdate: (change: (offer: Offer) => Offer) => void
): AiCalls {
  const [state, setState] = useState<Partial<Record<StepAiTask, AiCallState>>>({})
  // the newest run per task; an older run that ends later does not touch the state
  const runs = useRef<Record<StepAiTask, number>>({ draft: 0, details: 0, price: 0, pictures: 0 })
  const active = useRef(new Set<StepAiTask>())
  const latest = useRef(offer)
  useEffect(() => {
    latest.current = offer
  }, [offer])

  const run = async (
    task: StepAiTask,
    request: () => Promise<{ change: (offer: Offer) => Offer; error?: string | null }>,
    failed: (reason: string) => string = (reason) => reason,
    fillOnly?: boolean
  ): Promise<boolean> => {
    const id = ++runs.current[task]
    active.current.add(task)
    setState((s) => ({ ...s, [task]: { running: true, error: null, fillOnly } }))
    const done = (error: string | null): void => {
      if (runs.current[task] !== id) return
      active.current.delete(task)
      setState((s) => ({ ...s, [task]: { running: false, error, fillOnly } }))
    }
    try {
      const { change, error } = await request()
      onUpdate(change)
      done(error ?? null)
      return true
    } catch (e) {
      done(failed(message(e)))
      return false
    }
  }

  const id = offer.id
  const draft = (feedback: string | null): Promise<boolean> =>
    run('draft', async () => {
      const outcome = await api.draftOffer(id, feedback)
      return { change: (o) => applyDraftOutcome(o, outcome) }
    })
  const details = (): void =>
    void run(
      'details',
      async () => {
        const outcome = await api.proposeDetails(id)
        return {
          change: (o) => applyDetailsOutcome(o, outcome),
          error: outcome.error
            ? `Kategorie gewählt, aber die Merkmale hat die KI nicht ausgefüllt: ${outcome.error}`
            : null
        }
      },
      (reason) => `Kategorie und Merkmale vorschlagen hat nicht geklappt: ${reason}`
    )
  const aspects = (): void =>
    void run(
      'details',
      async () => {
        const outcome = await api.fillAspects(id)
        return { change: (o) => applyDetailsOutcome(o, outcome) }
      },
      (reason) => `Merkmale ausfüllen hat nicht geklappt: ${reason}`,
      true
    )
  const price = (): void =>
    void run('price', async () => {
      const outcome = await api.proposePrice(id)
      return { change: (o) => applyPriceOutcome(o, outcome) }
    })
  const pictures = (): void =>
    void run('pictures', async () => {
      const outcome = await api.proposePictures(id)
      return { change: (o) => applyPicturesOutcome(o, outcome) }
    })
  const start = (task: StepAiTask): void => {
    if (task === 'draft') void draft(null)
    else if (task === 'details') details()
    else if (task === 'price') price()
    else pictures()
  }

  // A new draft round (first draft, Korrigieren, "Übernehmen"): category and specifics, and the
  // picture set if the selection has none, start at once and side by side. A details call still
  // running for the older round is overtaken; its result is dropped when it comes (cost counts).
  // Opening an offer that already has drafts starts nothing.
  const rounds = useRef(offer.drafts.length)
  useEffect(() => {
    const now = offer.drafts.length
    const newRound = now > rounds.current
    rounds.current = now
    const current = latest.current
    if (!newRound || !canBeListed(current.status) || current.aiCostUsd >= AI_COST_CAP_USD) return
    // eBay's category and specifics: not for an offer made for Kleinanzeigen (Id 39)
    if (current.platform !== 'kleinanzeigen') details()
    if (dueAiTask('summary', current) === 'pictures' && !active.current.has('pictures')) {
      pictures()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer.drafts.length])

  return {
    state,
    running: (task) => state[task]?.running === true,
    draft,
    details,
    aspects,
    price,
    pictures,
    start
  }
}
