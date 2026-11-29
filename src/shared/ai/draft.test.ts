import { describe, expect, it } from 'vitest'
import type { Offer } from '../types'
import { ItemDraftSchema, TITLE_MAX, applyDraft, normalizeDraft, type ItemDraft } from './draft'

const draft: ItemDraft = {
  identification: ' Skylar Schwimmanzug XL ',
  title: 'x'.repeat(100),
  bullets: [' Marke: Skylar ', '', 'Größe: XL'],
  description: ' Schwarz-blau. ',
  categoryPath: 'Sport > Wassersport',
  categorySearchTerms: [' Schwimmanzug ', '', 'UV-Anzug Herren'],
  aspects: [
    { name: 'Marke', value: 'Skylar' },
    { name: 'Modell', value: ' ' }
  ],
  dimensionsCm: null,
  weightKg: 0.4,
  confidence: 'medium',
  questions: []
}

describe('ItemDraftSchema', () => {
  it('accepts the model output shape and rejects garbage', () => {
    expect(ItemDraftSchema.safeParse(draft).success).toBe(true)
    expect(ItemDraftSchema.safeParse({ ...draft, confidence: 'sure' }).success).toBe(false)
    expect(ItemDraftSchema.safeParse({ title: 'nur Titel' }).success).toBe(false)
  })
})

describe('normalizeDraft', () => {
  const normalized = normalizeDraft(draft)
  it('trims and caps the title at the eBay limit', () => {
    expect(normalized.title).toHaveLength(TITLE_MAX)
    expect(normalized.identification).toBe('Skylar Schwimmanzug XL')
  })
  it('trims the category search terms', () => {
    expect(normalized.categorySearchTerms).toEqual(['Schwimmanzug', 'UV-Anzug Herren'])
  })
  it('drops empty bullets and aspects', () => {
    expect(normalized.bullets).toEqual(['Marke: Skylar', 'Größe: XL'])
    expect(normalized.aspects).toEqual([{ name: 'Marke', value: 'Skylar' }])
  })
})

describe('applyDraft', () => {
  it('fills the offer fields and records the round, leaving the pictures alone', () => {
    const ebaySet = { basedOn: ['a', 'b', 'c'], pictures: [], leftOut: [], use: true }
    const offer = { pictureIds: ['a', 'b', 'c'], ebaySet, drafts: [] } as unknown as Offer
    const round = { createdAt: 't', feedback: null, pageUrl: null, draft: normalizeDraft(draft) }
    const applied = applyDraft(offer, round)
    expect(applied.title).toHaveLength(TITLE_MAX)
    expect(applied.weightKg).toBe(0.4)
    expect(applied.drafts).toEqual([round])
    expect(applied.pictureIds).toEqual(['a', 'b', 'c'])
    expect(applied.ebaySet).toBe(ebaySet)
  })
})
