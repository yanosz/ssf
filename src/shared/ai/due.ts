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
 * (Id 35). "Weiter" into the step starts it unless it already runs; category and specifics and
 * the picture set also start by themselves after every draft round (Id 37).
 */
export function dueAiTask(step: string, offer: Offer): StepAiTask | null {
  switch (step) {
    case 'item':
      return offer.drafts.length === 0 && offer.pictureIds.length > 0 ? 'draft' : null
    case 'details':
      return offer.ebayCategory === null || detailsOutdated(offer) ? 'details' : null
    case 'price':
      // a finn.no offer has an estimate of its own, in NOK (Id 40)
      if (offer.platform === 'finn') return offer.priceProposalNok === null ? 'price' : null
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
