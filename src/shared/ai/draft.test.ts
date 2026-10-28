import { describe, expect, it } from 'vitest'
import type { Offer } from '../types'
import {
  ItemDraftSchema,
  TITLE_MAX,
  applyDraft,
  normalizeDraft,
  toggleOptimize,
  type ItemDraft
} from './draft'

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
  pictureOrder: [2, 2, 7, -1],
  pictures: [
    { index: 0, crop: { x: 0.2, y: 0.1, width: 0.5, height: 0.8 }, duplicateOf: null },
    { index: 1, crop: { x: 0.9, y: 0, width: 0.5, height: 0.5 }, duplicateOf: 0 },
    { index: 7, crop: null, duplicateOf: null }
  ],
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
  it('trims the category search terms', () => {
    expect(normalized.categorySearchTerms).toEqual(['Schwimmanzug', 'UV-Anzug Herren'])
  })
  it('drops empty bullets and aspects', () => {
    expect(normalized.bullets).toEqual(['Marke: Skylar', 'Größe: XL'])
    expect(normalized.aspects).toEqual([{ name: 'Marke', value: 'Skylar' }])
  })
  it('repairs the picture order: unique, in range, complete', () => {
    expect(normalized.pictureOrder).toEqual([2, 0, 1])
  })
  it('keeps one picture entry per sent picture, dropping broken crops', () => {
    expect(normalized.pictures.map((p) => p.index)).toEqual([2, 0, 1])
    expect(normalized.pictures[1].crop).toEqual({ x: 0.2, y: 0.1, width: 0.5, height: 0.8 })
    expect(normalized.pictures[2]).toEqual({ index: 1, crop: null, duplicateOf: 0 })
    expect(normalized.pictures[0]).toEqual({ index: 2, crop: null, duplicateOf: null })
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
    expect(applied.pictureVariants['b']).toEqual({ enabled: false, crop: null, duplicateOf: 'a' })
    expect(applied.pictureVariants['a'].crop).not.toBeNull()
  })
  it('keeps my Optimieren choice across rounds', () => {
    const offer = {
      pictureIds: ['a', 'b', 'c'],
      drafts: [],
      pictureVariants: { a: { enabled: true, crop: null, duplicateOf: null } }
    } as unknown as Offer
    const round = { createdAt: 't', feedback: null, pageUrl: null, draft: normalizeDraft(draft, 3) }
    expect(applyDraft(offer, round).pictureVariants['a'].enabled).toBe(true)
  })
})

describe('toggleOptimize', () => {
  it('switches enabled and keeps the hints', () => {
    const offer = {
      pictureVariants: { a: { enabled: false, crop: null, duplicateOf: 'b' } }
    } as unknown as Offer
    const on = toggleOptimize(offer, 'a')
    expect(on.pictureVariants['a']).toEqual({ enabled: true, crop: null, duplicateOf: 'b' })
    expect(toggleOptimize(on, 'a').pictureVariants['a'].enabled).toBe(false)
    expect(toggleOptimize(offer, 'new').pictureVariants['new']).toEqual({
      enabled: true,
      crop: null,
      duplicateOf: null
    })
  })
})
