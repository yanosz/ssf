import { describe, expect, it } from 'vitest'
import type { Offer } from '../types'
import { ItemDraftSchema, TITLE_MAX, applyDraft, normalizeDraft, type ItemDraft } from './draft'

const draft: ItemDraft = {
  identification: ' Skylar Schwimmanzug XL ',
  title: 'x'.repeat(100),
  bullets: [' Marke: Skylar ', '', 'Größe: XL'],
  description: ' Schwarz-blau. ',
  categoryPath: 'Sport > Wassersport',
  aspects: [
    { name: 'Marke', value: 'Skylar' },
    { name: 'Modell', value: ' ' }
  ],
  dimensionsCm: null,
  weightKg: 0.4,
  pictureOrder: [2, 2, 7, -1],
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
  const normalized = normalizeDraft(draft, 3)
  it('trims and caps the title at the eBay limit', () => {
    expect(normalized.title).toHaveLength(TITLE_MAX)
    expect(normalized.identification).toBe('Skylar Schwimmanzug XL')
  })
  it('drops empty bullets and aspects', () => {
    expect(normalized.bullets).toEqual(['Marke: Skylar', 'Größe: XL'])
    expect(normalized.aspects).toEqual([{ name: 'Marke', value: 'Skylar' }])
  })
  it('repairs the picture order: unique, in range, complete', () => {
    expect(normalized.pictureOrder).toEqual([2, 0, 1])
  })
})

describe('applyDraft', () => {
  it('fills the offer fields, reorders pictures and records the round', () => {
    const offer = { pictureIds: ['a', 'b', 'c'], drafts: [] } as unknown as Offer
    const round = { createdAt: 't', feedback: null, pageUrl: null, draft: normalizeDraft(draft, 3) }
    const applied = applyDraft(offer, round)
    expect(applied.pictureIds).toEqual(['c', 'a', 'b'])
    expect(applied.title).toHaveLength(TITLE_MAX)
    expect(applied.weightKg).toBe(0.4)
    expect(applied.drafts).toEqual([round])
  })
})
