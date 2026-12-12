import { describe, expect, it } from 'vitest'
import { NO_TIER } from '../shipping/dhl'
import type {
  AiCostByProvider,
  CategoryAspect,
  NokPriceProposal,
  Offer,
  PriceProposal
} from '../types'
import type { DraftRound, ItemDraft } from './draft'
import {
  addAiCost,
  applyDetailsOutcome,
  applyDraftOutcome,
  applyPicturesOutcome,
  applyPriceOutcome,
  type DetailsOutcome,
  type PicturesOutcome,
  type PriceOutcome
} from './outcomes'

const itemDraft: ItemDraft = {
  identification: 'Workzone Stichsäge',
  title: 'Workzone Pendelhub Stichsäge 800 W',
  bullets: ['3 Sägeblätter'],
  description: 'Stichsäge mit Pendelhub.',
  categoryPath: 'Heimwerker > Sägen',
  categorySearchTerms: ['Stichsäge'],
  aspects: [{ name: 'Marke', value: 'Workzone' }],
  dimensionsCm: null,
  weightKg: null,
  confidence: 'high',
  questions: []
}
const round: DraftRound = {
  createdAt: '2026-12-02T10:00:00.000Z',
  feedback: null,
  pageUrl: null,
  model: 'claude-opus-5-5-fast',
  draft: itemDraft
}

/** An offer with one draft round, as the wizard has it after the first draft. */
const offer = {
  id: 'o',
  status: 'draft',
  pictureIds: ['a', 'b'],
  ebaySet: null,
  identification: 'Workzone Stichsäge',
  title: 'Workzone Pendelhub Stichsäge 800 W',
  bullets: ['3 Sägeblätter'],
  description: 'Stichsäge mit Pendelhub.',
  categoryPath: 'Heimwerker > Sägen',
  aspects: [{ name: 'Marke', value: 'Workzone' }],
  dimensionsCm: { length: 40, width: 30, height: 10 },
  weightKg: 2,
  drafts: [round],
  ebayCategory: null,
  ebayCategoryPickedByMe: false,
  conditionId: null,
  comps: [],
  compsQuery: '',
  priceProposal: null,
  startPriceEur: null,
  buyNowPriceEur: null,
  format: 'auction',
  shippingCheapTierId: null,
  shippingInsuredTierId: null,
  shippingHermesTierId: null,
  aiCostUsd: 0.05,
  aiCostByProvider: { anthropic: 0.05, openai: 0 },
  conditionText: ''
} as unknown as Offer

/** What one call cost at Anthropic or at OpenAI (Id 23). */
const anthropic = (usd: number): AiCostByProvider => ({ anthropic: usd, openai: 0 })
const openai = (usd: number): AiCostByProvider => ({ anthropic: 0, openai: usd })

const saws = { id: '42', path: 'Heimwerker > Sägen > Stichsägen' }
const ebayAspects: CategoryAspect[] = [
  {
    name: 'Produktart',
    required: true,
    recommended: false,
    selectionOnly: false,
    multi: false,
    values: ['Stichsäge']
  }
]
const details: DetailsOutcome = {
  category: saws,
  fill: {
    categoryId: '42',
    aspects: ebayAspects,
    filled: [{ name: 'Produktart', value: 'Stichsäge' }]
  },
  error: null,
  forRound: 1,
  cost: anthropic(0.02)
}
const proposal: PriceProposal = {
  marketValueEur: 25,
  startPriceEur: 10,
  buyNowPriceEur: 25,
  reasoning: 'Vergleichsangebote ab 20 EUR.',
  shippingWorthIt: true,
  createdAt: '2026-12-02T10:01:00.000Z'
}
const price: PriceOutcome = {
  comps: [{ title: 'Stichsäge', priceEur: 20, url: 'u', condition: 'Gebraucht' }],
  compsQuery: 'Workzone Pendelhub',
  proposal,
  cost: anthropic(0.01)
}
const pictures: PicturesOutcome = {
  pictureIds: ['a', 'b'],
  proposal: {
    order: [1, 0],
    pictures: [1, 0].map((index) => ({
      index,
      crop: null,
      rotate: '0' as const,
      light: 'ok' as const,
      colorCast: 'none' as const,
      duplicateOf: null,
      part: ''
    })),
    hero: null,
    details: []
  },
  cost: openai(0.06)
}

describe('addAiCost', () => {
  it('adds the cost of one call to what the offer has spent', () => {
    expect(addAiCost(offer, anthropic(0.02)).aiCostUsd).toBeCloseTo(0.07, 10)
    expect(addAiCost(offer, anthropic(0))).toBe(offer)
  })
  it('adds it to the provider of the model that answered, total and split agreeing (Id 23)', () => {
    const next = addAiCost(addAiCost(offer, openai(0.0107)), anthropic(0.3))
    expect(next.aiCostByProvider.anthropic).toBeCloseTo(0.35, 10)
    expect(next.aiCostByProvider.openai).toBeCloseTo(0.0107, 10)
    expect(next.aiCostUsd).toBeCloseTo(0.3607, 10)
    expect(next.aiCostUsd).toBeCloseTo(
      next.aiCostByProvider.anthropic + next.aiCostByProvider.openai,
      10
    )
  })
})

describe('applyDraftOutcome', () => {
  it('adds the round with its barcode check and its cost', () => {
    const ean = { checkedFor: 'a,b', ean: '4061459079890', pictureId: 'a', matches: [] }
    const next = applyDraftOutcome(offer, {
      round: { ...round, draft: { ...itemDraft, title: 'Neuer Titel' } },
      barcodeCheck: ean,
      cost: anthropic(0.08)
    })
    expect(next.drafts).toHaveLength(2)
    expect(next.title).toBe('Neuer Titel')
    expect(next.barcodeCheck).toEqual(ean)
    expect(next.aspects).toContainEqual({ name: 'EAN', value: '4061459079890' })
    expect(next.aiCostUsd).toBeCloseTo(0.13, 10)
  })
})

describe('applyDetailsOutcome', () => {
  it('sets category, specifics and round, and keeps what I typed during the call', () => {
    const typed = { ...offer, title: 'Mein Titel', conditionText: 'Kratzer' }
    const next = applyDetailsOutcome(typed, details)
    expect(next.title).toBe('Mein Titel')
    expect(next.conditionText).toBe('Kratzer')
    expect(next.ebayCategory).toEqual(saws)
    expect(next.detailsForRound).toBe(1)
    expect(next.aspects).toEqual([
      { name: 'Produktart', value: 'Stichsäge' },
      { name: 'Marke', value: 'Workzone' }
    ])
    expect(next.requiredAspects).toEqual({ categoryId: '42', names: ['Produktart'] })
    expect(next.aiCostUsd).toBeCloseTo(0.07, 10)
  })
  it('resets the condition for another category and keeps it for the same one', () => {
    expect(applyDetailsOutcome({ ...offer, conditionId: '3000' }, details).conditionId).toBeNull()
    const same = { ...offer, ebayCategory: saws, conditionId: '3000' }
    expect(applyDetailsOutcome(same, details).conditionId).toBe('3000')
  })
  it('fills the specifics of my own category and keeps it mine', () => {
    const mine = { ...offer, ebayCategory: saws, ebayCategoryPickedByMe: true }
    const next = applyDetailsOutcome(mine, details)
    expect(next.ebayCategoryPickedByMe).toBe(true)
    expect(next.aspects[0]).toEqual({ name: 'Produktart', value: 'Stichsäge' })
  })
  it('keeps the category I picked while the AI worked, but counts the cost', () => {
    const other = { id: '7', path: 'Werkzeug' }
    const mine = { ...offer, ebayCategory: other, ebayCategoryPickedByMe: true }
    expect(applyDetailsOutcome(mine, details)).toEqual({
      ...mine,
      aiCostUsd: 0.07,
      aiCostByProvider: anthropic(0.07)
    })
  })
  it('drops a result for an older draft round, but counts the cost', () => {
    const corrected = { ...offer, drafts: [round, round], title: 'Korrigiert' }
    expect(applyDetailsOutcome(corrected, details)).toEqual({
      ...corrected,
      aiCostUsd: 0.07,
      aiCostByProvider: anthropic(0.07)
    })
  })
  it('keeps the category when the fill failed', () => {
    const next = applyDetailsOutcome(offer, { ...details, fill: null, error: 'eBay weg' })
    expect(next.ebayCategory).toEqual(saws)
    expect(next.aspects).toEqual(offer.aspects)
  })
})

describe('applyPriceOutcome', () => {
  it('sets comps and proposal, fills only the prices I have not set', () => {
    const next = applyPriceOutcome({ ...offer, title: 'Mein Titel', buyNowPriceEur: 30 }, price)
    expect(next.title).toBe('Mein Titel')
    expect(next.comps).toEqual(price.comps)
    expect(next.compsQuery).toBe('Workzone Pendelhub')
    expect(next.priceProposal).toEqual(proposal)
    expect(next.startPriceEur).toBe(10)
    expect(next.buyNowPriceEur).toBe(30)
    expect(next.aiCostUsd).toBeCloseTo(0.06, 10)
  })
  it('fills the one price of a Kleinanzeigen offer with the market value (Id 39)', () => {
    const ad = { ...offer, platform: 'kleinanzeigen' } as Offer
    const next = applyPriceOutcome(ad, price)
    expect(next.buyNowPriceEur).toBe(Math.round(proposal.marketValueEur))
    expect(next.startPriceEur).toBeNull()
    expect(next.shippingCheapTierId).toBeNull()
    expect(next.aiCostUsd).toBeCloseTo(0.06, 10)
    expect(applyPriceOutcome({ ...ad, buyNowPriceEur: 12 }, price).buyNowPriceEur).toBe(12)
  })
  it('switches off the shipping I have not decided when the AI says it is not worth it', () => {
    const next = applyPriceOutcome(
      { ...offer, shippingInsuredTierId: 'dhl-paket-5' },
      { ...price, proposal: { ...proposal, shippingWorthIt: false } }
    )
    expect(next.shippingCheapTierId).toBe(NO_TIER)
    expect(next.shippingInsuredTierId).toBe('dhl-paket-5')
    expect(next.shippingHermesTierId).toBe(NO_TIER)
  })
})

describe('applyPicturesOutcome', () => {
  it('sets the set of pictures for the selection it was proposed for', () => {
    const next = applyPicturesOutcome(offer, pictures)
    expect(next.ebaySet?.basedOn).toEqual(['a', 'b'])
    expect(next.ebaySet?.pictures.map((p) => p.pictureId)).toEqual(['b', 'a'])
    expect(next.aiCostUsd).toBeCloseTo(0.11, 10)
  })
})

describe('outcomes of calls that ran side by side', () => {
  it('keeps both results and both costs, in either order', () => {
    const one = applyPicturesOutcome(applyDetailsOutcome(offer, details), pictures)
    const other = applyDetailsOutcome(applyPicturesOutcome(offer, pictures), details)
    for (const next of [one, other]) {
      expect(next.ebayCategory).toEqual(saws)
      expect(next.ebaySet?.pictures).toHaveLength(2)
      expect(next.aiCostUsd).toBeCloseTo(0.05 + 0.02 + 0.06, 10)
      expect(next.aiCostByProvider.anthropic).toBeCloseTo(0.05 + 0.02, 10)
      expect(next.aiCostByProvider.openai).toBeCloseTo(0.06, 10)
    }
    const all = applyPriceOutcome(one, price)
    expect(all.priceProposal).toEqual(proposal)
    expect(all.ebayCategory).toEqual(saws)
    expect(all.ebaySet).toEqual(one.ebaySet)
    expect(all.aiCostUsd).toBeCloseTo(0.14, 10)
    expect(all.aiCostByProvider.anthropic + all.aiCostByProvider.openai).toBeCloseTo(0.14, 10)
  })
})

describe('a finn.no offer (Id 40)', () => {
  const finn = { ...offer, platform: 'finn', priceNok: null, priceProposalNok: null } as Offer
  const proposalNok: NokPriceProposal = {
    marketValueNok: 450,
    packageSize: 'liten',
    reasoning: 'Ingen sammenlignbare annonser.',
    createdAt: '2026-12-06T10:00:00.000Z'
  }
  const nok: PriceOutcome = { proposalNok, cost: openai(0.01) }
  it('takes the estimate in NOK and fills the price only when I have not set one', () => {
    const next = applyPriceOutcome(finn, nok)
    expect(next.priceProposalNok).toEqual(proposalNok)
    expect(next.priceNok).toBe(450)
    expect(next.priceProposal).toBeNull()
    expect(next.buyNowPriceEur).toBeNull()
    expect(next.comps).toEqual([])
    expect(next.aiCostUsd).toBeCloseTo(0.06, 10)
    expect(next.aiCostByProvider).toEqual({ anthropic: 0.05, openai: 0.01 })
    expect(applyPriceOutcome({ ...finn, priceNok: 300 }, nok).priceNok).toBe(300)
  })
  it('leaves the price empty when the estimate is no amount', () => {
    const none = { proposalNok: { ...proposalNok, marketValueNok: 0 }, cost: openai(0) }
    expect(applyPriceOutcome(finn, none).priceNok).toBeNull()
  })
  it('says why a picture was left out in Norwegian', () => {
    const [first, second] = pictures.proposal.pictures
    const twice: PicturesOutcome = {
      ...pictures,
      proposal: { ...pictures.proposal, pictures: [first, { ...second, duplicateOf: 1 }] }
    }
    const reason = (o: Offer): string | undefined =>
      applyPicturesOutcome(o, twice).ebaySet?.leftOut[0]?.reason
    expect(reason(finn)).toBe('Viser nesten det samme som bilde 1')
    expect(reason(offer)).toBe('Zeigt fast dasselbe wie Bild 1')
  })
})
