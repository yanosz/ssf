import { canBeListed } from '../listingChecks'
import { isCurrentSet } from '../pictureVariant'
import type { Offer } from '../types'
import type { AiTask } from './models'

/**
 * A draft round came after the category and specifics were chosen (Id 35), e.g. a correction
 * that says it is another thing. Offers without the mark (older ones) are never outdated.
 */
export function detailsOutdated(offer: Offer): boolean {
  return (
    offer.ebayCategory !== null &&
    offer.detailsForRound !== undefined &&
    offer.detailsForRound < offer.drafts.length
  )
}

/** The AI calls that belong to a wizard step; the text review runs beside them (Id 36). */
export type StepAiTask = Exclude<AiTask, 'review'>

/**
 * The AI call a wizard step still needs before it is any use, null when its result is there
 * (Id 35). Nothing runs by itself: "Weiter" into the step or the step's start button runs it.
 */
export function dueAiTask(step: string, offer: Offer): StepAiTask | null {
  switch (step) {
    case 'item':
      return offer.drafts.length === 0 && offer.pictureIds.length > 0 ? 'draft' : null
    case 'details':
      return offer.ebayCategory === null || detailsOutdated(offer) ? 'details' : null
    case 'price':
      return offer.priceProposal === null ? 'price' : null
    case 'summary':
      return canBeListed(offer.status) &&
        offer.pictureIds.length > 0 &&
        !isCurrentSet(offer.ebaySet, offer.pictureIds)
        ? 'pictures'
        : null
    default:
      return null
  }
}
