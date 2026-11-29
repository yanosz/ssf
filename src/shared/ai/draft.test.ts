import { describe, expect, it } from 'vitest'
import type { Offer } from '../types'
import {
  ItemDraftSchema,
  TITLE_MAX,
  applyDraft,
  barcodePrompt,
  draftUserPrompt,
  normalizeDraft,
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

describe('barcode', () => {
  const match = { title: 'CASALUX LED-Lichtleiste 2er', priceEur: 14.99, url: 'u', condition: null }
  const check = { checkedFor: 'a,b', ean: '4061459079890', pictureId: 'b', matches: [match] }
  const round = { createdAt: 't', feedback: null, pageUrl: null, draft: normalizeDraft(draft) }

  it('tells the AI the number and what eBay lists under it', () => {
    const text = draftUserPrompt(2, check)
    expect(text).toContain('EAN 4061459079890')
    expect(text).toContain('- CASALUX LED-Lichtleiste 2er (14.99 EUR)')
    expect(barcodePrompt({ ...check, matches: [] })).toContain('kein Angebot')
  })
  it('says nothing without a barcode', () => {
    expect(barcodePrompt(null)).toBe('')
    expect(barcodePrompt({ ...check, ean: null })).toBe('')
    expect(draftUserPrompt(2)).not.toContain('Strichcode')
  })
  it('adds the EAN as an item specific unless the AI already did', () => {
    const offer = { pictureIds: ['a', 'b'], drafts: [], barcodeCheck: check } as unknown as Offer
    expect(applyDraft(offer, round).aspects).toEqual([
      { name: 'Marke', value: 'Skylar' },
      { name: 'EAN', value: '4061459079890' }
    ])
    const own = { ...round, draft: { ...round.draft, aspects: [{ name: 'ean', value: '123' }] } }
    expect(applyDraft(offer, own).aspects).toEqual([{ name: 'ean', value: '123' }])
    const none = { pictureIds: ['a'], drafts: [] } as unknown as Offer
    expect(applyDraft(none, round).aspects).toEqual([{ name: 'Marke', value: 'Skylar' }])
  })
})
