import { describe, expect, it } from 'vitest'
import type { EbaySet, Offer } from '../types'
import { detailsOutdated, dueAiTask } from './due'

const round = {} as Offer['drafts'][number]
const category = { id: '185', path: 'Software' }

/** A fresh offer with two pictures, nothing from the AI yet. */
const fresh = {
  status: 'draft',
  pictureIds: ['a', 'b'],
  drafts: [],
  ebayCategory: null,
  ebayCategoryPickedByMe: false,
  priceProposal: null,
  ebaySet: null
} as unknown as Offer

describe('dueAiTask', () => {
  it('wants the first draft only while there is none', () => {
    expect(dueAiTask('item', fresh)).toBe('draft')
    expect(dueAiTask('item', { ...fresh, drafts: [round] })).toBeNull()
    expect(dueAiTask('item', { ...fresh, pictureIds: [] })).toBeNull()
  })

  it('wants category and specifics without a category or when outdated', () => {
    const drafted = { ...fresh, drafts: [round] }
    expect(dueAiTask('details', drafted)).toBe('details')
    const chosen = { ...drafted, ebayCategory: category, detailsForRound: 1 }
    expect(dueAiTask('details', chosen)).toBeNull()
    expect(dueAiTask('details', { ...chosen, drafts: [round, round] })).toBe('details')
  })

  it('wants a price proposal while there is none', () => {
    expect(dueAiTask('price', fresh)).toBe('price')
    expect(dueAiTask('price', { ...fresh, priceProposal: {} as Offer['priceProposal'] })).toBeNull()
  })

  it('wants the NOK estimate of a finn.no offer while there is none (Id 40)', () => {
    const finn = { ...fresh, platform: 'finn', priceProposalNok: null } as Offer
    expect(dueAiTask('price', finn)).toBe('price')
    // the euro proposal does not count for finn.no
    expect(dueAiTask('price', { ...finn, priceProposal: {} as Offer['priceProposal'] })).toBe(
      'price'
    )
    const estimated = { ...finn, priceProposalNok: {} as Offer['priceProposalNok'] }
    expect(dueAiTask('price', estimated)).toBeNull()
  })

  it('wants a picture set for the current selection of an offer not yet on eBay', () => {
    expect(dueAiTask('summary', fresh)).toBe('pictures')
    const set = { basedOn: ['a', 'b'] } as EbaySet
    expect(dueAiTask('summary', { ...fresh, ebaySet: set })).toBeNull()
    expect(dueAiTask('summary', { ...fresh, ebaySet: set, pictureIds: ['a'] })).toBe('pictures')
    expect(dueAiTask('summary', { ...fresh, status: 'scheduled' })).toBeNull()
  })

  it('has nothing for steps without AI', () => {
    for (const step of ['pictures', 'condition', 'shipping']) {
      expect(dueAiTask(step, fresh)).toBeNull()
    }
  })
})

describe('detailsOutdated', () => {
  it('is true only after a draft round that came later than the choice', () => {
    const chosen = { ...fresh, drafts: [round], ebayCategory: category, detailsForRound: 1 }
    expect(detailsOutdated(chosen)).toBe(false)
    expect(detailsOutdated({ ...chosen, drafts: [round, round] })).toBe(true)
  })

  it('never holds for offers from before the mark or without a category', () => {
    const old = { ...fresh, drafts: [round, round], ebayCategory: category }
    expect(detailsOutdated(old)).toBe(false)
    expect(detailsOutdated({ ...fresh, drafts: [round, round], detailsForRound: 0 })).toBe(false)
  })
})
