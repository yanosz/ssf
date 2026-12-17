import type {
  AiCostByProvider,
  BarcodeCheck,
  CategoryAspect,
  Comp,
  EbayCategory,
  ListingText,
  Offer,
  TextReviewResult
} from '@shared/types'
import {
  AI_COST_CAP_USD,
  addCosts,
  callCost,
  formatUsd,
  NO_AI_COST,
  totalUsd
} from '@shared/ai/cost'
import { hasAskedAspects } from '@shared/ai/aspects'
import type { PageContext } from '@shared/ai/draft'
import type {
  DetailsOutcome,
  DraftOutcome,
  PicturesOutcome,
  PriceOutcome
} from '@shared/ai/outcomes'
import { findComps } from '@shared/comps'
import { isProductNumber } from '@shared/ean'
import { FINN_CONDITIONS } from '@shared/finn'
import { KA_CONDITIONS } from '@shared/kleinanzeigen'
import { langOf, type Lang } from '@shared/lang'
import { MESSAGES } from '@shared/messages'
import { categoryQueries, mergeCategories } from '@shared/ebay/categories'
import { mapLimit } from '@shared/mapLimit'
import { listingShipping } from '@shared/shipping/dhl'
import { searchComps } from '../ebay/browse'
import { aspectsForCategory, conditionsForCategory, suggestCategories } from '../ebay/taxonomy'
import { downscaleForAi } from '../pictures/downscale'
import { currentPictures } from '../pictures/library'
import { loadUpright } from '../pictures/upright'
import { readProductBarcodes } from '../platform/barcode'
import { loadAiModel } from '../config'
import * as store from '../store'
import { fillAspectsWithAi } from './aspects'
import { chooseCategory } from './category'
import { requestDraft } from './draft'
import { requestPictureSet } from './pictures'
import { proposeNokPriceWithAi, proposePriceWithAi } from './price'
import { requestTextReview } from './review'

/*
 * The AI tasks of the wizard. Like every AI call they save nothing: the renderer applies the
 * outcome to the offer as it stands then (Id 37).
 */

/**
 * Throws once the AI cost of an offer reached the per-offer cap (Id 23), in the language of the
 * offer's place (Id 40).
 */
function checkCostCap(spentUsd: number, lang: Lang): void {
  if (spentUsd >= AI_COST_CAP_USD) {
    throw new Error(MESSAGES[lang].costCap(formatUsd(spentUsd), formatUsd(AI_COST_CAP_USD)))
  }
}

/** Name of the offer's condition in its category, e.g. "Gebraucht"; null when unknown. */
async function conditionName(offer: Offer): Promise<string | null> {
  // an offer for Kleinanzeigen has their four conditions and no eBay category (Id 39)
  if (offer.platform === 'kleinanzeigen') {
    return KA_CONDITIONS.find((c) => c.id === offer.conditionId)?.name ?? null
  }
  // an offer for finn.no has the five of FINN's form, e.g. "Pent brukt - I god stand" (Id 40)
  if (offer.platform === 'finn') {
    return FINN_CONDITIONS.find((c) => c.id === offer.conditionId)?.name ?? null
  }
  if (!offer.ebayCategory || !offer.conditionId) return null
  const conditions = await conditionsForCategory(offer.ebayCategory.id).catch(() => [])
  return conditions.find((c) => c.id === offer.conditionId)?.name ?? null
}

/**
 * The offer's selected pictures downscaled for the AI, after the per-offer cost cap (Id 23). The
 * checks throw at once, before anything is started next to it.
 */
function picturesForAi(offer: Offer): Promise<string[]> {
  const lang = langOf(offer.platform)
  checkCostCap(offer.aiCostUsd, lang)
  const pictures = currentPictures()
  const selected = offer.pictureIds.map((pid) => pictures.get(pid))
  if (selected.length === 0 || selected.some((p) => !p)) {
    throw new Error(MESSAGES[lang].picturesMissing)
  }
  return Promise.all(selected.map((p) => downscaleForAi(p!, lang)))
}

/** The AI composes the set of pictures for eBay from the offer's selection (Id 24). */
export async function runPictureProposal(id: string): Promise<PicturesOutcome> {
  const offer = await store.getOffer(id)
  const images = await picturesForAi(offer)
  const model = await loadAiModel()
  const { proposal, usage } = await requestPictureSet(
    images,
    offer.title,
    model,
    langOf(offer.platform)
  )
  return { pictureIds: offer.pictureIds, proposal, cost: callCost(usage, model) }
}

/** Longest side at which pictures are searched for barcodes: read fine at 1024 px in the test. */
const BARCODE_READ_SIDE = 2000
/** Product numbers looked up per offer; a bundle with more parts is described by its pictures. */
const BARCODES_MAX = 8
/** Pictures read for barcodes at the same time. */
const BARCODE_READS_AT_ONCE = 4

/**
 * Looks for a product barcode on the offer's pictures and looks the number up on eBay (Id 31).
 * Done once per selection; the result travels with the offer. A failure only means no barcode.
 */
async function barcodeCheckFor(offer: Offer): Promise<BarcodeCheck | null> {
  const checkedFor = [...offer.pictureIds].sort().join(',')
  const known = offer.barcodeCheck ?? null
  // read again when an older version kept a number that is no product number
  if (known?.checkedFor === checkedFor && (known.ean === null || isProductNumber(known.ean))) {
    return known
  }
  try {
    const pictures = currentPictures()
    // every picture is read: a bundle carries a number per product, each on another picture;
    // several at a time, but not all of them decoded at once (Id 37)
    const perPicture = await mapLimit(
      offer.pictureIds,
      BARCODE_READS_AT_ONCE,
      async (pictureId) => {
        const picture = pictures.get(pictureId)
        if (!picture) return []
        const jpeg = (await loadUpright(picture, BARCODE_READ_SIDE)).toJPEG(85)
        return (await readProductBarcodes(jpeg)).filter(isProductNumber)
      }
    )
    const found = new Map<string, string>()
    perPicture.forEach((codes, i) => {
      for (const code of codes) if (!found.has(code)) found.set(code, offer.pictureIds[i])
    })
    // listings that mention each number, all at once; no hit is an answer too, an error is not
    // worth failing for
    const codes = await Promise.all(
      [...found].slice(0, BARCODES_MAX).map(async ([ean, pictureId]) => ({
        ean,
        pictureId,
        matches: await searchComps(ean, null, 5).catch((): Comp[] => [])
      }))
    )
    const [first, ...more] = codes
    if (!first) return { checkedFor, ean: null, pictureId: null, matches: [] }
    return { checkedFor, ...first, more }
  } catch (error) {
    console.error('barcode check failed', error)
    return known
  }
}

/** One AI round for an offer, with the per-offer cost cap (Id 23) checked first. */
export async function runDraftRound(
  id: string,
  input: { feedback: string } | { page: PageContext } | null
): Promise<DraftOutcome> {
  const offer = await store.getOffer(id)
  // the barcodes are read while the pictures are downscaled for the AI (Id 37)
  const downscaled = picturesForAi(offer)
  const [images, barcodeCheck] = await Promise.all([downscaled, barcodeCheckFor(offer)])
  const model = await loadAiModel()
  const { draft, usage } = await requestDraft(
    images,
    offer.drafts,
    input,
    barcodeCheck,
    model,
    langOf(offer.platform)
  )
  const round = {
    createdAt: new Date().toISOString(),
    feedback: input && 'feedback' in input ? input.feedback : null,
    pageUrl: input && 'page' in input ? input.page.url : null,
    model,
    draft
  }
  return { round, barcodeCheck, cost: callCost(usage, model) }
}

/**
 * Category and eBay's item specifics for the current draft (Ids 5, 35): the AI picks the
 * category unless I picked one myself, then fills that category's specifics.
 */
export async function runDetailsProposal(id: string): Promise<DetailsOutcome> {
  const offer = await store.getOffer(id)
  checkCostCap(offer.aiCostUsd, langOf(offer.platform))
  let category = offer.ebayCategory
  let cost = NO_AI_COST
  if (!category || !offer.ebayCategoryPickedByMe) {
    const proposal = await proposeCategory(offer)
    category = proposal.category
    cost = addCosts(cost, proposal.cost)
  }
  if (!category) throw new Error('eBay schlägt keine Kategorie vor. Bitte oben eine suchen.')
  // a failed fill keeps the category: it is chosen and paid for, the step says what failed
  let fill: Awaited<ReturnType<typeof fillEbayAspects>> = null
  let error: string | null = null
  try {
    fill = await fillEbayAspects(
      { ...offer, ebayCategory: category },
      offer.aiCostUsd + totalUsd(cost)
    )
  } catch (e) {
    error = e instanceof Error ? e.message : String(e)
  }
  if (fill) cost = addCosts(cost, fill.cost)
  return {
    category,
    fill: fill && { categoryId: fill.categoryId, aspects: fill.aspects, filled: fill.filled },
    error,
    forRound: offer.drafts.length,
    cost
  }
}

/** "Merkmale von der KI ausfüllen lassen" in Kategorie & Merkmale (Id 5). */
export async function runAspectsFill(id: string): Promise<DetailsOutcome> {
  const offer = await store.getOffer(id)
  const fill = await fillEbayAspects(offer, offer.aiCostUsd)
  if (!fill || !offer.ebayCategory) throw new Error('Erst eine eBay-Kategorie wählen.')
  const { cost, ...filled } = fill
  return {
    category: offer.ebayCategory,
    fill: filled,
    error: null,
    forRound: offer.drafts.length,
    cost
  }
}

/**
 * eBay's item specifics of the offer's category filled in by the AI (Id 5); null without a
 * category. Throws when eBay or the AI fail or the cost cap (Id 23) is reached.
 */
async function fillEbayAspects(
  offer: Offer,
  spentUsd: number
): Promise<{
  categoryId: string
  aspects: CategoryAspect[]
  filled: Offer['aspects']
  cost: AiCostByProvider
} | null> {
  const category = offer.ebayCategory
  if (!category) return null
  const aspects = await aspectsForCategory(category.id)
  if (!hasAskedAspects(aspects))
    return { categoryId: category.id, aspects, filled: [], cost: NO_AI_COST }
  checkCostCap(spentUsd, langOf(offer.platform))
  const model = await loadAiModel()
  const { filled, usage } = await fillAspectsWithAi(offer, aspects, model)
  return { categoryId: category.id, aspects, filled, cost: callCost(usage, model) }
}

/**
 * Best eBay category for the draft (Id 5): eBay's suggestions for the title, the AI's search
 * terms and the AI's path leaf are merged, then the AI picks among them. eBay's own ranking
 * alone is weak for niche items.
 */
async function proposeCategory(
  offer: Offer
): Promise<{ category: EbayCategory | null; cost: AiCostByProvider }> {
  try {
    const queries = categoryQueries(offer.title, offer)
    const lists = await Promise.all(queries.map((q) => suggestCategories(q).catch(() => [])))
    const candidates = mergeCategories(...lists).slice(0, 20)
    if (candidates.length === 0) return { category: offer.ebayCategory, cost: NO_AI_COST }
    if (candidates.length === 1) return { category: candidates[0], cost: NO_AI_COST }
    const model = await loadAiModel()
    const { category, usage } = await chooseCategory(offer, candidates, model)
    return { category: category ?? candidates[0], cost: callCost(usage, model) }
  } catch (error) {
    console.error('category proposal failed', error)
    return { category: offer.ebayCategory, cost: NO_AI_COST }
  }
}

/**
 * Price step (Id 7): comps from the Browse API, then the AI's start price proposal. An offer for
 * finn.no (Id 40) gets the AI's estimate in NOK with a package size, without comps.
 */
export async function runPriceProposal(id: string): Promise<PriceOutcome> {
  const offer = await store.getOffer(id)
  checkCostCap(offer.aiCostUsd, langOf(offer.platform))
  if (offer.platform === 'finn') {
    const model = await loadAiModel()
    const { proposal, usage } = await proposeNokPriceWithAi(
      offer,
      await conditionName(offer),
      model
    )
    return { proposalNok: proposal, cost: callCost(usage, model) }
  }
  // the comps and the name of my condition at the same time (Id 37)
  const startedAt = Date.now()
  const [found, condition] = await Promise.all([
    findComps(offer.title, (query) => searchComps(query, offer.ebay.itemId)).catch((error) => {
      console.error('comps failed', error)
      return { comps: offer.comps, query: offer.compsQuery }
    }),
    conditionName(offer)
  ])
  const { comps, query: compsQuery } = found
  console.log(
    'comps',
    `${((Date.now() - startedAt) / 1000).toFixed(1)} s`,
    comps.length,
    '|',
    compsQuery
  )
  // an ad on Kleinanzeigen is pickup only (Id 32); else the cheapest option the listing carries
  const cheapest =
    offer.platform === 'kleinanzeigen' ? null : (listingShipping(offer).options[0] ?? null)
  const model = await loadAiModel()
  const { proposal, usage } = await proposePriceWithAi(
    offer,
    condition,
    comps,
    cheapest?.priceEur ?? null,
    model
  )
  return { comps, compsQuery, proposal, cost: callCost(usage, model) }
}

/**
 * "Text prüfen lassen" (Id 36): a proposal for description and bullets, applied only on my
 * confirmation in the renderer. The text comes from the fields, so unsaved edits count too.
 */
export async function runTextReview(id: string, text: ListingText): Promise<TextReviewResult> {
  const offer = await store.getOffer(id)
  const lang = langOf(offer.platform)
  checkCostCap(offer.aiCostUsd, lang)
  const model = await loadAiModel()
  const { review, usage } = await requestTextReview(
    text,
    {
      identification: offer.identification,
      conditionName: await conditionName(offer),
      conditionText: offer.conditionText,
      aspects: offer.aspects
    },
    model,
    lang
  )
  // the renderer adds the cost; the text changes when I confirm the proposal
  return { review, model, cost: callCost(usage, model) }
}
