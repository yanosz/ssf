import { wholeEuros } from '../kleinanzeigen'
import { langOf } from '../lang'
import { NO_TIER, listingShipping } from '../shipping/dhl'
import type {
  AiCostByProvider,
  BarcodeCheck,
  CategoryAspect,
  Comp,
  EbayCategory,
  NokPriceProposal,
  Offer,
  PriceProposal
} from '../types'
import { applyAspectFill } from './aspects'
import { addCosts, totalUsd } from './cost'
import { applyDraft, type DraftRound } from './draft'
import { buildEbaySet, type PictureProposal } from './pictures'

/*
 * What an AI call produced (docs/reqs.txt Id 37). The main process returns it and saves
 * nothing; the renderer applies it to the offer as it stands when the answer comes, so calls
 * running side by side, and my typing meanwhile, do not overwrite each other. Every outcome
 * carries the cost of its own call per provider (Id 23), which is added to what the offer has
 * spent by then.
 */

export interface DraftOutcome {
  round: DraftRound
  /** The barcode check the round was made with (Id 31); null when it could not be done. */
  barcodeCheck: BarcodeCheck | null
  cost: AiCostByProvider
}

export interface DetailsOutcome {
  /** The category the AI chose, or mine whose specifics it filled. */
  category: EbayCategory
  /** eBay's specifics of that category filled by the AI; null when the fill failed. */
  fill: { categoryId: string; aspects: CategoryAspect[]; filled: Offer['aspects'] } | null
  /** Why the fill failed (the category is kept), else null. */
  error: string | null
  /** The number of draft rounds it was computed for (Id 35). */
  forRound: number
  cost: AiCostByProvider
}

/** The price of an offer for ebay.de or Kleinanzeigen: comps in euros and the proposal. */
export interface EuroPriceOutcome {
  comps: Comp[]
  compsQuery: string
  proposal: PriceProposal
  cost: AiCostByProvider
}

/** The price of an offer for finn.no (Id 40): the AI's estimate in NOK, without comps. */
export interface NokPriceOutcome {
  proposalNok: NokPriceProposal
  cost: AiCostByProvider
}

export type PriceOutcome = EuroPriceOutcome | NokPriceOutcome

export interface PicturesOutcome {
  /** The selection the proposal's indices refer to. */
  pictureIds: string[]
  proposal: PictureProposal
  cost: AiCostByProvider
}

/**
 * A call is paid for whether its result is used or not (Id 23). The total and the split per
 * provider grow by the same amount, so they always agree.
 */
export function addAiCost(offer: Offer, cost: AiCostByProvider): Offer {
  const usd = totalUsd(cost)
  if (usd === 0) return offer
  return {
    ...offer,
    aiCostUsd: offer.aiCostUsd + usd,
    aiCostByProvider: addCosts(offer.aiCostByProvider, cost)
  }
}

/** A new draft round: it replaces the text fields, as every round does (Id 19). */
export function applyDraftOutcome(offer: Offer, outcome: DraftOutcome): Offer {
  return addAiCost(
    applyDraft({ ...offer, barcodeCheck: outcome.barcodeCheck }, outcome.round),
    outcome.cost
  )
}

/**
 * Category and specifics (Ids 5, 35). Dropped, except for the cost, when a newer draft round came
 * meanwhile (it is about the older text) or when I picked another category myself meanwhile.
 * Another category resets the condition value (Id 6).
 */
export function applyDetailsOutcome(offer: Offer, outcome: DetailsOutcome): Offer {
  const paid = addAiCost(offer, outcome.cost)
  if (outcome.forRound < offer.drafts.length) return paid
  const sameCategory = outcome.category.id === offer.ebayCategory?.id
  if (!sameCategory && offer.ebayCategoryPickedByMe) return paid
  const next: Offer = {
    ...paid,
    ebayCategory: outcome.category,
    ebayCategoryPickedByMe: sameCategory && offer.ebayCategoryPickedByMe,
    conditionId: sameCategory ? offer.conditionId : null,
    detailsForRound: outcome.forRound
  }
  const { fill } = outcome
  return fill ? applyAspectFill(next, fill.categoryId, fill.aspects, fill.filled) : next
}

/**
 * Comps and price proposal (Id 7). The proposed prices and the AI's shipping verdict only fill
 * what I have not decided yet.
 */
export function applyPriceOutcome(offer: Offer, outcome: PriceOutcome): Offer {
  // an offer for finn.no (Id 40): the estimate fills the price in NOK unless I set one
  if ('proposalNok' in outcome) {
    const { marketValueNok } = outcome.proposalNok
    return addAiCost(
      {
        ...offer,
        priceProposalNok: outcome.proposalNok,
        priceNok: offer.priceNok ?? (marketValueNok >= 1 ? marketValueNok : null)
      },
      outcome.cost
    )
  }
  const { proposal } = outcome
  // an offer for Kleinanzeigen (Id 39) has one price, the ad's: what the thing is worth
  if (offer.platform === 'kleinanzeigen') {
    return addAiCost(
      {
        ...offer,
        comps: outcome.comps,
        compsQuery: outcome.compsQuery,
        priceProposal: proposal,
        buyNowPriceEur: offer.buyNowPriceEur ?? wholeEuros(proposal.marketValueEur)
      },
      outcome.cost
    )
  }
  const noShipping = !proposal.shippingWorthIt || listingShipping(offer).options.length === 0
  return addAiCost(
    {
      ...offer,
      comps: outcome.comps,
      compsQuery: outcome.compsQuery,
      priceProposal: proposal,
      startPriceEur: offer.startPriceEur ?? proposal.startPriceEur,
      buyNowPriceEur: offer.buyNowPriceEur ?? proposal.buyNowPriceEur,
      shippingCheapTierId: offer.shippingCheapTierId ?? (noShipping ? NO_TIER : null),
      shippingInsuredTierId: offer.shippingInsuredTierId ?? (noShipping ? NO_TIER : null),
      shippingHermesTierId: offer.shippingHermesTierId ?? (noShipping ? NO_TIER : null)
    },
    outcome.cost
  )
}

/** The set of pictures for eBay (Id 24), for the selection it was proposed for. */
export function applyPicturesOutcome(offer: Offer, outcome: PicturesOutcome): Offer {
  return addAiCost(
    {
      ...offer,
      ebaySet: buildEbaySet(outcome.pictureIds, outcome.proposal, langOf(offer.platform))
    },
    outcome.cost
  )
}
